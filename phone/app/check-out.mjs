// Envoy's first sentence in assets/out.html, checked with no phone, no Envoy and nobody called: the page runs here
// against a stand-in for the app and for the voice session. build.sh runs it; a build with a broken one stops there.
//   node check-out.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const page = readFileSync(join(import.meta.dirname, 'assets/out.html'), 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const tick = () => new Promise(r => setImmediate(r));
const piece = v => ({ data: new Int16Array(320).fill(v) }); // 20 ms: loud or quiet
const LOUD = 1000;

async function run(first) {
  const seen = { posts: [], sent: [], said: 0, dialed: [], log: [], done: [] };
  let pc, tap, clock = 1e12; // the page's clock: every piece of sound is 20 ms later, as on a call
  const node = { connect: x => x, gain: {} };
  const ctx = vm.createContext({
    setTimeout, clearTimeout, setInterval, clearInterval, atob, btoa, Blob, console, Date: { now: () => clock },
    URL: { createObjectURL: () => 'blob:' },
    Native: {
      config: () => '{"errand":"e1","call":"c0"}',
      post: (id, path, body, sdp) => seen.posts.push({ id, path, body, sdp }),
      rep: () => seen.said++, dial: n => seen.dialed.push(n), log: (a, b) => seen.log.push(`${a}: ${b}`),
      done: (a, b) => seen.done.push(a), keys: () => 0,
    },
    AudioContext: class {
      audioWorklet = { addModule: async () => {} }; destination = {};
      async resume() {} close() {}
      createMediaStreamDestination() { return { stream: { getAudioTracks: () => [{}] } }; }
      createGain() { return { ...node, gain: {} }; }
      createMediaStreamSource() { return node; }
    },
    AudioWorkletNode: class { constructor(_, name) { this.port = { postMessage() {} }; if (name === 'tap') tap = this; } connect(x) { return x; } },
    Audio: class {},
    RTCPeerConnection: class {
      constructor() { pc = this; this.localDescription = { sdp: 'offer' }; }
      addTrack() {} close() {} async createOffer() { return {}; } async setLocalDescription() {} async setRemoteDescription() {}
      createDataChannel() { return this.dc = { readyState: 'open', send: s => seen.sent.push(JSON.parse(s)) }; }
    },
  });
  vm.runInContext(page, ctx);
  const event = e => pc.dc.onmessage({ data: JSON.stringify(e) });
  for (let i = 0; i < 5 && !seen.posts.length; i++) await tick();
  assert.equal(seen.posts[0].path, '/e/e1/voice/session?line=1');
  ctx.posted(seen.posts[0].id, 200, 'c1', 'answer', '+15551230000', '30', encodeURIComponent(first));
  for (let i = 0; i < 5; i++) await tick();
  pc.ontrack({ streams: [{}] });
  event({ type: 'session.started' });
  return { seen, ctx, event, hear: (v, n = 1) => { for (let i = 0; i < n; i++) { clock += 20; tap.port.onmessage(piece(v)); } } };
}

// 1. an errand with a first sentence: spoken before anybody is dialed, played at the pick up, pauses dropped while it catches up
{
  const { seen, ctx, event, hear } = await run('Say hi: you call for Dr. Lee');
  assert.deepEqual(seen.sent, [{ type: 'session.instructions.append', delegation_id: null, content: 'Say hi: you call for Dr. Lee' }]);
  hear(0, 5); hear(LOUD, 100); event({ type: 'session.output_transcript.delta', delta: 'Hi, this is Envoy.' }); hear(0, 40);
  await tick();
  assert.deepEqual(seen.dialed, [], 'nobody is dialed while the sentence is still being spoken');
  hear(0);
  await tick();
  assert.deepEqual(seen.dialed, ['+15551230000']);
  assert.ok(seen.log.includes('first sentence: ready, 2.0 s'), seen.log.join(' | '));
  hear(LOUD, 20); event({ type: 'session.output_transcript.delta', delta: ' Hello? Anybody?' }); // to a phone that still rings
  assert.equal(seen.said, 0, 'nothing goes to the phone before the call\'s sound is open');
  ctx.answered(); ctx.opened();
  assert.equal(seen.said, 100, 'the whole sentence, and only the sentence, at the pick up');
  const lines = seen.posts.filter(p => p.path === '/e/e1/voice/lines').map(p => JSON.parse(p.body));
  assert.ok(lines.some(l => l.answered));
  assert.deepEqual(lines.find(l => l.lines.length).lines, [{ role: 'envoy', text: 'Hi, this is Envoy.' }]);
  hear(0, 10); hear(LOUD);
  assert.equal(seen.said, 107, 'behind by two seconds: 120 ms of a pause is kept, the rest is dropped');
  assert.deepEqual(seen.done, []);
}

// 2. a menu comes first (or an older Envoy): no sentence, the phone dials at once and Envoy is heard from the pick up
{
  const { seen, ctx, hear } = await run('');
  assert.deepEqual(seen.sent, []);
  assert.deepEqual(seen.dialed, ['+15551230000']);
  hear(LOUD, 10);
  ctx.opened();
  assert.equal(seen.said, 0);
  hear(LOUD, 3); hear(0, 30);
  assert.equal(seen.said, 33, 'not behind: pauses are kept');
}

console.log('first sentence ok');
process.exit(0);
