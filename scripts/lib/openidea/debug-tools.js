'use strict';

const fs = require('fs');
const path = require('path');
const { readText, Positions } = require('./text');
const { PROJECT_WINDOW } = require('./workspace');

const DEFAULT_TIMEOUT = 30;
const OUTPUT_KEPT = 20000;
const OUTPUT_SHOWN = 4000;
const FRAMES_SHOWN = 10;
const VALUES_SHOWN = 40;
const VALUE_LIMIT = 300;
const STEPS = { step_over: 'over', step_into: 'into', step_out: 'out' };

const shorten = text => (text.length > VALUE_LIMIT ? `${text.slice(0, VALUE_LIMIT)}…` : text);

/** One debugged program of a session: it starts it, waits for it to stop at a breakpoint, and shows what is there. */
class Debugger {
  constructor(workspace) {
    this.workspace = workspace;
    this.breakpoints = new Map();
    this.reset();
  }

  reset() {
    this.session = null;
    this.thread = null;
    this.ended = null;
    this.output = '';
    this.wake = () => {};
  }

  invoke(command, args) {
    return this.workspace.client.invoke(command, args, PROJECT_WINDOW);
  }

  listen() {
    if (this.listening === this.workspace.client) return;
    this.listening = this.workspace.client;
    const previous = this.workspace.client.onEvent;
    this.workspace.client.onEvent = event => {
      previous(event);
      if (event.type === 'debug') this.observe(event);
    };
  }

  observe({ session, event }) {
    if (event.kind === 'output' && event.category !== 'telemetry') this.output = (this.output + event.output).slice(-OUTPUT_KEPT);
    // A program may debug the ones it starts as sessions of their own; the one that stopped is the one to look at.
    if (event.kind === 'stopped') Object.assign(this, { session, thread: event.threadId, reason: event.description || event.reason });
    if (event.kind === 'exited') this.ended = `exited with code ${event.code}`;
    if (event.kind === 'terminated') this.ended ||= 'ended';
    if (['stopped', 'terminated'].includes(event.kind)) this.wake();
  }

  /** Waits until the program stops or ends. */
  async pause(seconds = DEFAULT_TIMEOUT) {
    if (this.thread === null && !this.ended) {
      await new Promise(resolve => {
        const timer = setTimeout(resolve, seconds * 1000);
        this.wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
    return this.describe();
  }

  newOutput() {
    const text = this.output.slice(-OUTPUT_SHOWN).trimEnd();
    this.output = '';
    return text ? `Output:\n${text}` : '';
  }

  async describe() {
    if (this.ended && this.thread === null) return [`The program ${this.ended}.`, this.newOutput()].filter(Boolean).join('\n');
    if (this.thread === null) return ['The program is running. Use action "pause" to stop it, or "wait" to wait longer.', this.newOutput()].filter(Boolean).join('\n');
    const [frame] = await this.invoke('debug_stack_trace', { session: this.session, threadId: this.thread });
    this.frame = frame;
    return [`Stopped (${this.reason}) in ${this.place(frame)}`, this.source(frame), await this.locals(frame), this.newOutput()].filter(Boolean).join('\n');
  }

  place(frame) {
    return `${frame.name}${frame.path ? ` at ${this.workspace.display(frame.path)}:${frame.line + 1}` : ''}`;
  }

  source(frame) {
    if (!frame.path || !fs.existsSync(frame.path)) return '';
    const positions = new Positions(readText(frame.path));
    return frame.line < positions.starts.length ? `> ${frame.line + 1}: ${positions.lineText(frame.line).trim()}` : '';
  }

  async locals(frame) {
    const scopes = await this.invoke('debug_scopes', { session: this.session, frameId: frame.id });
    const scope = scopes.find(({ expensive }) => !expensive);
    if (!scope) return '';
    const values = (await this.invoke('debug_variables', { session: this.session, reference: scope.variablesReference })).filter(({ name }) => !/^(?:special|function|class) variables$/.test(name));
    if (!values.length) return '';
    return [`${scope.name}:`, ...values.slice(0, VALUES_SHOWN).map(value => `  ${this.value(value)}`), ...(values.length > VALUES_SHOWN ? [`  … and ${values.length - VALUES_SHOWN} more`] : [])].join(
      '\n'
    );
  }

  value({ name, value, typeName }) {
    return `${name ? `${name} = ` : ''}${shorten(value)}${typeName ? ` (${typeName})` : ''}`;
  }

  needStop() {
    if (this.session === null) throw new Error('nothing is being debugged; use action "start"');
    if (this.thread === null) throw new Error(this.ended ? `the program ${this.ended}` : 'the program is running; use action "pause" first');
  }

  async setBreakpoints(list) {
    const files = new Map([...this.breakpoints.keys()].map(file => [file, []]));
    for (const { relative_path: relative, line, condition } of list) {
      const file = this.workspace.resolve(relative);
      if (!fs.existsSync(file)) throw new Error(`${relative} does not exist`);
      files.set(file, [...(files.get(file) || []), { line: line - 1, condition: condition || null, hitCondition: null, logMessage: null, enabled: true }]);
    }
    this.breakpoints = new Map([...files].filter(([, points]) => points.length));
    for (const [file, breakpoints] of files) await this.invoke('debug_set_breakpoints', { path: file, breakpoints });
  }

  /** How to start a file under the debugger of its language. */
  async launch({ relative_path: relative, test, args = [], cwd, env = {} }) {
    const file = this.workspace.resolve(relative);
    if (!fs.existsSync(file)) throw new Error(`${relative} does not exist`);
    const base = { name: path.basename(file), request: 'launch', program: file, args, cwd: cwd ? this.workspace.resolve(cwd) : this.workspace.root, env };
    if (/\.py$/.test(file)) {
      await this.workspace.installTool('debugpy');
      const { interpreter } = this.workspace.python;
      const extra = { ...(interpreter ? { python: [interpreter] } : {}), justMyCode: false, console: 'internalConsole' };
      if (!test) return { ...base, adapter: 'debugpy', extraJson: JSON.stringify(extra) };
      const target = `${file}${test === '*' ? '' : `::${test.replace(/\//g, '::')}`}`;
      return { ...base, adapter: 'debugpy', program: null, args: [target, ...args], cwd: base.cwd, extraJson: JSON.stringify({ ...extra, module: 'pytest' }) };
    }
    if (/\.[cm]?[jt]s$/.test(file)) {
      if (test) throw new Error('test is for pytest; start the test runner of the project as the program instead');
      await this.workspace.installTool('js-debug');
      return { ...base, adapter: 'js-debug', extraJson: JSON.stringify({ type: 'pwa-node', console: 'internalConsole' }) };
    }
    throw new Error('Python, JavaScript and TypeScript programs can be debugged');
  }

  async start(args) {
    await this.stop();
    this.reset();
    const config = await this.launch(args);
    if (args.breakpoints) await this.setBreakpoints(args.breakpoints);
    this.listen();
    this.session = await this.invoke('debug_start', { config });
    this.root = this.session;
    return this.pause(args.timeout);
  }

  async go(command, extra, timeout) {
    this.needStop();
    const { session, thread } = this;
    this.thread = null;
    this.wake = () => {};
    await this.invoke(command, { session, threadId: thread, ...extra });
    return this.pause(timeout);
  }

  async evaluate(expression) {
    this.needStop();
    const result = await this.invoke('debug_evaluate', { session: this.session, frameId: this.frame.id, expression });
    const children = result.variablesReference ? await this.invoke('debug_variables', { session: this.session, reference: result.variablesReference }) : [];
    const inner = children.filter(({ name }) => !/^(?:special|function|class) variables$/.test(name));
    return [this.value({ ...result, name: '' }), ...inner.slice(0, VALUES_SHOWN).map(child => `  ${this.value(child)}`), this.newOutput()].filter(Boolean).join('\n');
  }

  async stack() {
    this.needStop();
    const frames = await this.invoke('debug_stack_trace', { session: this.session, threadId: this.thread });
    return frames
      .slice(0, FRAMES_SHOWN)
      .map((frame, index) => `${index}: ${this.place(frame)}`)
      .join('\n');
  }

  async selectFrame(index) {
    this.needStop();
    const frames = await this.invoke('debug_stack_trace', { session: this.session, threadId: this.thread });
    if (!frames[index]) throw new Error(`there are ${frames.length} frames`);
    this.frame = frames[index];
    return [this.place(this.frame), this.source(this.frame), await this.locals(this.frame)].filter(Boolean).join('\n');
  }

  async stop() {
    if (this.root && !this.ended) await this.invoke('debug_stop', { session: this.root }).catch(() => {});
    const running = Boolean(this.root);
    this.root = null;
    this.session = null;
    this.thread = null;
    return running ? 'Stopped debugging.' : 'Nothing was being debugged.';
  }
}

async function debug(workspace, args) {
  await workspace.start();
  workspace.debugger ||= new Debugger(workspace);
  const { debugger: session } = workspace;
  const { action, timeout } = args;
  if (action === 'start') return session.start(args);
  if (action === 'breakpoints') {
    await session.setBreakpoints(args.breakpoints || []);
    return `${args.breakpoints?.length || 0} breakpoints are set.`;
  }
  if (STEPS[action]) return session.go('debug_step', { kind: STEPS[action] }, timeout);
  if (action === 'continue') return session.go('debug_resume', {}, timeout);
  if (action === 'wait') return session.pause(timeout);
  if (action === 'pause') {
    const [thread] = await session.invoke('debug_threads', { session: session.session });
    await session.invoke('debug_pause', { session: session.session, threadId: thread.id });
    return session.pause(timeout);
  }
  if (action === 'evaluate') return session.evaluate(args.expression);
  if (action === 'stack') return session.stack();
  if (action === 'frame') return session.selectFrame(args.frame || 0);
  if (action === 'stop') return session.stop();
  throw new Error(`unknown action ${action}`);
}

module.exports = { debug };
