'use strict';
/**
 * Tests for scripts/hooks/desktop-notify.js.
 *
 * Only checks the title and text; it never sends a real notification.
 *
 * Run with: node tests/hooks/desktop-notify.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { buildNotification } = require(path.join(__dirname, '..', '..', 'scripts', 'hooks', 'desktop-notify.js'));

console.log('=== Testing desktop-notify.js ===\n');

let passed = 0;
let failed = 0;

function test(desc, fn) {
  try {
    fn();
    console.log(`  ✓ ${desc}`);
    passed++;
  } catch (e) {
    console.log(`  ✗ ${desc}: ${e.message}`);
    failed++;
  }
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desktop-notify-'));
let fileCount = 0;

const user = content => ({ source: 'USER_EXPLICIT', type: 'USER_INPUT', status: 'DONE', content });
const reply = content => ({ source: 'MODEL', type: 'PLANNER_RESPONSE', status: 'DONE', content });
const toolCall = () => ({ source: 'MODEL', type: 'PLANNER_RESPONSE', status: 'DONE', tool_calls: [{ name: 'run_command', args: {} }] });
const toolResult = content => ({ source: 'MODEL', type: 'GENERIC', status: 'DONE', content });
const systemMessage = content => ({ source: 'SYSTEM', type: 'SYSTEM_MESSAGE', status: 'DONE', content });

/** Writes `steps` as an agy transcript and returns the notification its Stop payload gives. */
function agyNotification(steps) {
  const transcriptPath = path.join(dir, `transcript-${fileCount++}.jsonl`);
  fs.writeFileSync(transcriptPath, steps.map(step => (typeof step === 'string' ? step : JSON.stringify(step))).join('\n') + '\n');
  return buildNotification({ hookEventName: 'Stop', terminationReason: 'NO_TOOL_CALL', transcriptPath });
}

test('Claude Code: shows the first line of the reply in the payload', () => {
  assert.deepStrictEqual(buildNotification({ last_assistant_message: '\n改好了。\n\n细节' }), { title: 'Claude Code', body: '改好了。' });
});

test('Claude Code: a payload without a reply shows Done', () => {
  assert.deepStrictEqual(buildNotification({ transcript_path: '/nope.jsonl' }), { title: 'Claude Code', body: 'Done' });
});

test('agy: shows the first line of the last reply in the transcript', () => {
  assert.deepStrictEqual(agyNotification([user('改一下'), reply('正在改'), toolCall(), toolResult('ok'), reply('改好了。\n\n细节')]), {
    title: 'agy',
    body: '改好了。'
  });
});

test('agy: skips tool calls, tool results, system messages, and blank replies after the last reply', () => {
  const steps = [user('跑测试'), reply('测试在后台跑'), toolCall(), toolResult('RUNNING'), systemMessage('task done'), reply('\n')];
  assert.strictEqual(agyNotification(steps).body, '测试在后台跑');
});

test('agy: a turn that ended without a reply does not show the previous turn', () => {
  assert.deepStrictEqual(agyNotification([user('第一问'), reply('第一答'), user('第二问'), toolCall()]), { title: 'agy', body: 'Done' });
});

test('agy: a long reply is cut to 100 characters', () => {
  assert.strictEqual(agyNotification([user('写长点'), reply('长'.repeat(150))]).body, `${'长'.repeat(100)}...`);
});

test('agy: finds the reply in a transcript larger than the tail that is read', () => {
  assert.strictEqual(agyNotification([user('查日志'), toolResult('x'.repeat(400 * 1024)), reply('查完了')]).body, '查完了');
});

test('agy: a broken line does not hide the reply', () => {
  assert.strictEqual(agyNotification([user('查'), reply('查完了'), '{"source":"MODEL","ty']).body, '查完了');
});

test('agy: a missing transcript shows Done', () => {
  assert.deepStrictEqual(buildNotification({ transcriptPath: path.join(dir, 'missing.jsonl') }), { title: 'agy', body: 'Done' });
});

fs.rmSync(dir, { recursive: true, force: true });

console.log(`\nPassed: ${passed}`);
console.log(`Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
