// Records a browser tab at 60 fps by taking the frames Chrome pushes, one JPEG per change, and encoding them when told to stop.
// `agent-browser record` asked for 60 fps delivers 22 to 31 distinct frames a second; this delivers 49 to 60 in motion.
// Frames reach the disk as they arrive, so a recorder that dies loses nothing: `--encode` builds the video from what is there.
//   node record.mjs <browser cdp url> <out.mkv> [url of the tab]   record until SIGTERM
//   node record.mjs --encode <out.mkv>                             encode the frames a dead recorder left behind
// Needs Node 22+ (built-in WebSocket) and ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const FPS = 60;
const now = () => Date.now() / 1000;
const framesDir = out => out.replace(/\.mkv$/, '.frames');

function encode(out) {
  const dir = framesDir(out);
  const read = name => Number(fs.readFileSync(path.join(dir, name), 'utf8'));
  const rows = fs
    .readFileSync(path.join(dir, 'times.tsv'), 'utf8')
    .split('\n')
    .map(line => line.split('\t'))
    .filter(([, file]) => file && fs.existsSync(path.join(dir, file)) && fs.statSync(path.join(dir, file)).size > 0)
    .map(([time, file]) => [Number(time), file])
    .sort((a, b) => a[0] - b[0]);
  if (!rows.length) throw new Error(`no frames in ${dir}`);
  const last = rows[rows.length - 1];
  const end = fs.existsSync(path.join(dir, 'end')) ? read('end') : last[0] + 0.5;
  const list = ['ffconcat version 1.0'];
  rows.forEach(([time, file], i) => {
    // the first frame may predate the recording: count it from the start, so marks and video share one clock
    const from = i ? time : read('start');
    const next = i + 1 < rows.length ? rows[i + 1][0] : Math.max(end, time + 0.1);
    list.push(`file ${file}`, `duration ${Math.max(next - from, 0.001).toFixed(6)}`);
  });
  list.push(`file ${last[1]}`);
  fs.writeFileSync(path.join(dir, 'list.txt'), list.join('\n'));
  const vf = `fps=${FPS},scale=trunc(iw/2)*2:trunc(ih/2)*2:out_range=tv,format=yuv420p`;
  const args = ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-vf', vf];
  const r = spawnSync('ffmpeg', [...args, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-g', String(FPS), out], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg failed, frames kept in ${dir}: ${r.stderr || r.error}`);
  const perSecond = {};
  for (const [time] of rows) perSecond[Math.floor(time)] = (perSecond[Math.floor(time)] || 0) + 1;
  fs.rmSync(dir, { recursive: true });
  console.log(`saved ${out}: ${rows.length} frames, ${Math.max(...Object.values(perSecond))} in the busiest second`);
}

async function record(browserUrl, out, tabUrl) {
  const dir = framesDir(out);
  const boxesFile = out.replace(/\.mkv$/, '.boxes.json');
  fs.mkdirSync(dir, { recursive: true });
  const times = fs.openSync(path.join(dir, 'times.tsv'), 'w');
  const cursor = fs.readFileSync(path.join(import.meta.dirname, 'cursor.js'), 'utf8');
  const boxHook = `(() => {
    if (window.top !== window || window.__ptvBoxHook) return;
    window.__ptvBoxHook = true;
    const rectOf = target => {
      const els = typeof target === 'string' ? [...document.querySelectorAll(target)] : (target ? [target] : []);
      const rects = els.map(el => el.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
      if (!rects.length) return null;
      const d = window.devicePixelRatio || 1;
      return [
        Math.round(Math.min(...rects.map(r => r.left)) * d),
        Math.round(Math.min(...rects.map(r => r.top)) * d),
        Math.round(Math.max(...rects.map(r => r.right)) * d),
        Math.round(Math.max(...rects.map(r => r.bottom)) * d)
      ];
    };
    const emit = (kind, name, target) => {
      const box = rectOf(target);
      if (box && typeof window.__ptvLogBox === 'function') {
        try { window.__ptvLogBox(JSON.stringify({ kind, name: String(name || '').slice(0, 80), box })); } catch {}
      }
    };
    window.__ptvMarkBox = (name, sel) => emit('named', name, sel);
    addEventListener('mousedown', e => {
      const t = e.target && e.target.closest ? (e.target.closest('button,a,[role=tab],[role=menuitem],[role=option],[role=radio],[role=switch],input,textarea,select,label,summary') || e.target) : e.target;
      const label = (t && (t.innerText || t.getAttribute?.('aria-label') || t.getAttribute?.('placeholder') || '') || '').trim().split(/\\s+/).join(' ');
      emit('click', label, t);
    }, true);
  })();`;
  const ws = new WebSocket(browserUrl);
  const pending = new Map();
  let id = 0;
  let count = 0;
  let session = null;
  let stopped = false;
  let startTs = 0;

  const saveBox = entry => {
    let data = { named: {}, clicks: [] };
    try { data = JSON.parse(fs.readFileSync(boxesFile, 'utf8')); } catch {}
    data.named ||= {};
    data.clicks ||= [];
    const t = startTs ? Number((now() - startTs).toFixed(2)) : 0;
    if (entry.kind === 'named' && entry.name) {
      data.named[entry.name] = { t, box: entry.box };
    } else if (entry.kind === 'click') {
      data.clicks.push({ t, label: entry.name || '', box: entry.box });
    }
    fs.writeFileSync(boxesFile, JSON.stringify(data, null, 2));
  };

  const send = (method, params = {}, sessionId = session) =>
    new Promise((resolve, reject) => {
      pending.set(++id, m => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });

  const finish = asked => {
    if (stopped) return;
    stopped = true;
    if (asked) fs.writeFileSync(path.join(dir, 'end'), String(now()));
    ws.close();
    // the last frames are still being written
    setTimeout(() => {
      fs.closeSync(times);
      encode(out);
      process.exit(asked ? 0 : 3);
    }, 400);
  };

  ws.onmessage = event => {
    const m = JSON.parse(event.data);
    if (m.id) {
      pending.get(m.id)?.(m);
      pending.delete(m.id);
    } else if (m.method === 'Page.screencastFrame' && !stopped) {
      const file = `${String(++count).padStart(6, '0')}.jpg`;
      send('Page.screencastFrameAck', { sessionId: m.params.sessionId }).catch(() => {});
      fs.writeFile(path.join(dir, file), Buffer.from(m.params.data, 'base64'), () => {});
      fs.writeSync(times, `${m.params.metadata.timestamp}\t${file}\n`);
    } else if (m.method === 'Runtime.bindingCalled' && m.params.name === '__ptvLogBox' && !stopped) {
      try { saveBox(JSON.parse(m.params.payload)); } catch {}
    } else if (m.method === 'Target.detachedFromTarget' && m.params.sessionId === session) {
      finish(false);
    }
  };
  ws.onclose = () => finish(false);
  process.on('SIGTERM', () => finish(true));

  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error(`cannot connect to ${browserUrl}`));
  });
  const { targetInfos } = await send('Target.getTargets');
  const tabs = targetInfos.filter(t => t.type === 'page' && !/^(chrome|devtools)/.test(t.url));
  const tab = tabs.find(t => t.url === tabUrl) || tabs[0];
  if (!tab) throw new Error('no page to record');
  session = (await send('Target.attachToTarget', { targetId: tab.targetId, flatten: true })).sessionId;
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Runtime.addBinding', { name: '__ptvLogBox' });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: cursor + '\n' + boxHook });
  await send('Runtime.evaluate', { expression: cursor + '\n' + boxHook });
  await send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
  startTs = now();
  fs.writeFileSync(path.join(dir, 'start'), String(startTs));
  console.log(`recording ${tab.url}`);
}

const [first, second, third] = process.argv.slice(2);
try {
  if (first === '--encode') encode(second);
  else await record(first, second, third);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
