// The phone's calls, answered by AI Rep: the helper's sound on one side, a live voice session on the other.
// Does what Rep's browser page does (src/pages/try.js), with the call where the microphone was.
//   node bridge.mjs --code '<code>' answer every incoming call of the business that code is for (practice: nothing
//                                   saved or emailed). The code comes from AI Rep's Phone line page, "Connect a phone". It is kept in
//                                   .line-code next to this file, so the next start needs no code.
//   node bridge.mjs                 the same with the kept code. With none kept: the install in the folder above, by its key
//   node bridge.mjs --real          the same, for real
//   node bridge.mjs <business id>   by the install's key, when this AI Rep has several businesses
//   node bridge.mjs --dial <number> call that number and let the rep talk
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import wrtc from '@roamhq/wrtc';
import * as phone from './phone.mjs';

const { RTCPeerConnection, nonstandard: { RTCAudioSource, RTCAudioSink } } = wrtc;
const args = process.argv.slice(2);
const real = args.includes('--real');
const dialTo = args.includes('--dial') ? args[args.indexOf('--dial') + 1] : null;
const given = args.includes('--code') ? String(args[args.indexOf('--code') + 1] || '').trim() : '';
let biz = args.find(a => !a.startsWith('--') && a !== dialTo && a !== given);

// A line code: one business's doors, then # and the secret that opens them and nothing else (never printed).
const KEPT = join(import.meta.dirname, '.line-code');
const code = given || (existsSync(KEPT) ? readFileSync(KEPT, 'utf8').trim() : '');
if (code && !/^https?:\/\/[^#\s]+\/api\/b\/[\w-]+#\w+$/.test(code)) { console.error('That is not a line code. Copy the whole code from AI Rep\'s Phone line page, "Connect a phone", and put it in quotes.'); process.exit(1); }
if (given) writeFileSync(KEPT, given + '\n', { mode: 0o600 });

// With no code: the install this folder sits in, its address from deploy.json, its key from .key (never printed).
const read = file => { try { return JSON.parse(readFileSync(join(import.meta.dirname, '..', file), 'utf8')); } catch { return {}; } };
const address = read('deploy.json').routes?.[0]?.pattern;
const BASE = process.env.AIREP_URL || (address ? `https://${address}` : '');
const KEY = read('.key').KEY;
if (!code && (!BASE || !KEY)) { console.error('Give this a line code: node bridge.mjs --code \'<the code from AI Rep, Phone line, "Connect a phone">\''); process.exit(1); }
const headers = code ? { 'x-airep-line': code.slice(code.indexOf('#') + 1) } : { 'x-airep-key': KEY };
const doors = () => code ? code.slice(0, code.indexOf('#')) : `${BASE}/api/b/${biz}`;
const LOGS = join(import.meta.dirname, 'logs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const post = (path, body, raw, more = {}) => fetch(doors() + path, {
  method: 'POST', headers: { ...headers, ...more, 'content-type': raw ? 'application/sdp' : 'application/json' },
  body: raw ? body : JSON.stringify(body), signal: AbortSignal.timeout(20000),
});

// With a line code: tell AI Rep the phone is here (its Phone line page shows that) and get the greeting back.
let me = null;
async function hello() {
  me ||= await phone.about();
  const r = await post('/line/hello', { ...me, mode: real ? 'real' : 'practice' });
  if (r.status === 401) { console.error('AI Rep no longer takes this line code. Make a new one on its Phone line page, "Connect a phone", and start again with --code.'); process.exit(1); }
  if (!r.ok) throw new Error(`AI Rep did not answer: ${r.status}`);
  return (await r.json()).greeting;
}

// ponytail: the greeting is read off the Try it page; ask the rep session for a door and use that.
async function greeting() {
  const page = await (await fetch(`${BASE}/b/${biz}/try`, { headers })).text();
  const found = page.match(/data-greeting="([^"]*)"/)?.[1];
  if (!found) throw new Error('no greeting for this business (wrong id or key?)');
  return found.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);
}

// One call that is already connected, from hello to hang up.
async function talk(say, log, number = '') {
  const helper = await phone.sound();
  const pc = new RTCPeerConnection();
  const pickedUp = Date.now();
  let callId = null, sink = null, over = null, pending = 0, watch = null, spoke = false;
  const done = new Promise(resolve => { over = why => { log('end', why); resolve(); }; });
  const handled = new Set(), lines = {};
  const flush = role => {
    const l = lines[role]; delete lines[role];
    if (l && callId) { log(role, l.text); return post('/voice/lines', { call_id: callId, lines: [{ role, text: l.text }] }).catch(() => {}); }
  };
  const heard = (role, delta) => {
    if (!delta) return;
    let l = lines[role];
    if (!l || Date.now() - l.at > 2500) { if (!delta.trim()) return; flush(role); l = lines[role] = { text: '' }; }
    l.text += (/[.!?]$/.test(l.text) && !/^\s/.test(delta) ? ' ' : '') + delta; l.at = Date.now();
  };
  try {
    const ready = new Promise((resolve, reject) => {
      helper.stderr.on('data', d => { log('phone', String(d).trim()); if (String(d).includes('ready')) resolve(); });
      helper.on('exit', code => { reject(new Error('the sound helper stopped: ' + code)); over('helper stopped'); });
    });
    helper.stdin.on('error', () => {});
    await Promise.race([ready, sleep(10000).then(() => { throw new Error('the sound helper did not start'); })]);

    // the caller to the rep: 10 ms frames of 16 kHz
    const source = new RTCAudioSource();
    let rest = Buffer.alloc(0);
    helper.stdout.on('data', d => {
      rest = Buffer.concat([rest, d]);
      for (; rest.length >= 320; rest = rest.subarray(320)) {
        const samples = new Int16Array(160);
        for (let i = 0; i < 160; i++) samples[i] = rest.readInt16LE(i * 2);
        source.onData({ samples, sampleRate: 16000, bitsPerSample: 16, channelCount: 1, numberOfFrames: 160 });
      }
    });
    // the rep to the caller, brought down to 16 kHz mono
    pc.ontrack = ({ track }) => {
      sink = new RTCAudioSink(track);
      sink.ondata = ({ samples, sampleRate, channelCount = 1 }) => {
        const step = sampleRate / 16000 * channelCount, out = Buffer.alloc(Math.floor(samples.length / step) * 2);
        for (let i = 0; i < out.length / 2; i++) {
          let sum = 0;
          for (let j = 0; j < step; j++) sum += samples[i * step + j];
          out.writeInt16LE(Math.round(sum / step), i * 2);
          if (!spoke && Math.abs(sum / step) > 1000) { spoke = true; log('timing', `rep's first sound ${Date.now() - pickedUp} ms after pick up`); }
        }
        if (helper.stdin.writable) helper.stdin.write(out);
      };
    };
    pc.addTrack(source.createTrack());

    const dc = pc.createDataChannel('oai-events');
    const send = o => dc.readyState === 'open' && dc.send(JSON.stringify(o));
    const tool = async item => {
      if (!item.call_id || handled.has(item.call_id)) return;
      handled.add(item.call_id); pending++;
      let result;
      try {
        let args = {}; try { args = JSON.parse(item.arguments || '{}'); } catch { /* none */ }
        result = await (await post('/voice/tool', { call_id: callId, name: item.name, args })).json();
      } catch { result = { ok: false, error: 'internal_error' }; }
      log('tool', item.name);
      send({ type: 'response.item.create', item: { type: 'function_call_output', call_id: item.call_id, output: JSON.stringify(result) } });
      if (!--pending) send({ type: 'response.create' });
    };
    dc.onmessage = m => {
      let e; try { e = JSON.parse(m.data); } catch { return; }
      if (e.type === 'session.started') send({ type: 'session.commentary.append', delegation_id: null, content: say });
      else if (e.type === 'session.input_transcript.delta') heard('caller', e.delta);
      else if (e.type === 'session.output_transcript.delta') heard('rep', e.delta);
      else if (e.type === 'response.event' && e.event?.type === 'response.output_item.done' && e.event.item?.type === 'function_call') tool(e.event.item);
      else if (e.type === 'session.closed') over('the voice session closed');
      else if (e.type === 'error') log('error', e.error?.message || 'voice session error');
    };
    pc.onconnectionstatechange = () => ['failed', 'disconnected', 'closed'].includes(pc.connectionState) && over('the voice link dropped');

    await pc.setLocalDescription(await pc.createOffer());
    const r = await post(`/voice/session${real ? '' : '?dry=1'}`, pc.localDescription.sdp, true, code && number ? { 'x-caller': number } : {});
    if (!r.ok) throw new Error(`Rep refused the call: ${r.status} ${(await r.text()).slice(0, 200)}`);
    callId = r.headers.get('x-call-id');
    await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
    log('call', callId + (real ? '' : ' (practice)'));

    watch = setInterval(async () => {
      try { if ((await phone.call()).state === 'idle') over('the phone hung up'); }
      catch (e) { over(e.message); }
    }, 1000);
    await done;
  } finally {
    clearInterval(watch);
    await Promise.all([flush('caller'), flush('rep')]);
    if (callId) await post('/voice/lines', { call_id: callId, lines: [], end: true }).catch(() => {});
    sink?.stop(); pc.close();
    helper.stdin.end();
    await phone.hangup().catch(() => {});
  }
}

function logger() {
  mkdirSync(LOGS, { recursive: true });
  const file = join(LOGS, new Date().toISOString().replace(/[:.]/g, '-') + '.log');
  return (what, text) => {
    const line = `${new Date().toISOString()} ${what}: ${text}`;
    console.log(line); appendFileSync(file, line + '\n');
  };
}

// No id given: the one business of this install, the test suite's demo businesses aside.
// ponytail: the list is read off the /app page; ask the rep session for a door and use that.
if (!biz && !code) {
  const r = await fetch(`${BASE}/app`, { headers }), page = await r.text();
  const all = [...page.matchAll(/href="\/b\/([\w-]+)[^"]*"[\s\S]*?<span class="t">([^<]*)</g)].map(m => ({ id: m[1], name: m[2] }));
  const mine = all.filter(b => !b.id.startsWith('demo-'));
  biz = new URL(r.url).pathname.match(/^\/b\/([\w-]+)/)?.[1] || (mine.length === 1 ? mine[0].id : null);
  if (!biz) {
    console.log(all.length ? 'Which business? Run it again with one of these ids:\n' + all.map(b => `  ${b.id}  ${b.name}`).join('\n')
      : 'No business is set up in this AI Rep yet. Finish its setup first.');
    process.exit(1);
  }
}

const say = code ? await hello() : await greeting();
if (code) setInterval(() => hello().catch(() => {}), 60000); // the Phone line page shows "Connected" while these keep coming
if (dialTo) {
  await phone.dial(dialTo);
  await phone.until(['active'], 45);
  await talk(say, logger());
  process.exit(0);
}
console.log(`waiting for calls (${code ? doors().split('/').pop() : biz}, ${real ? 'REAL' : 'practice'})`);
for (let down = false; ;) {
  try {
    const now = await phone.call();
    if (down) { console.log('phone is back'); down = false; }
    if (now.state === 'ringing') {
      const log = logger();
      log('ringing', now.number || 'number not shown');
      const rang = Date.now();
      await phone.answer();
      await phone.until(['active'], 10);
      log('timing', `picked up ${Date.now() - rang} ms after the ring was seen`);
      await talk(say, log, now.number);
    }
  } catch (e) {
    if (!down) console.log('problem: ' + e.message);
    down = true;
    await sleep(5000);
  }
  await sleep(700);
}
