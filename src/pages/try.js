// The place where an owner meets the rep. Talking comes first: one button starts a real voice call in the browser (GPT-Live over
// WebRTC), in the voice the owner picks, for as long as they like. Typing is the quiet way to ask the same rep (the backend model
// alone, POST /api/b/<id>/chat). Both run the same tools on the server. The key never reaches the browser: the page sends its
// WebRTC offer to us, and the voice model's tool calls come back through the page to /voice/tool.
import { esc } from '../lib/ui.js';
import { greetingOf, VOICES } from '../lib/agent.js';
import { fxHtml } from './actions.js';

// lean: inside a Setup step, where the numbered things to do already say how to use it
export function tryWidget(biz, { lean = false } = {}) {
  const asks = biz.booking === 'book'
    ? ['When can I come in? Mornings are best.', 'What are your hours?', 'I need to leave a message.', 'Can I talk to a person?']
    : ['Can I get an appointment this week?', 'What are your hours?', 'I need to leave a message.', 'Can I talk to a person?'];
  return `<div class="trywrap"><div class="card" id="try" data-biz="${esc(biz.id)}" data-rep="${esc(biz.rep_name)}" data-greeting="${esc(greetingOf(biz))}">
<div class="callbar"><button type="button" class="callbtn" id="talk"><i></i><span>Talk to ${esc(biz.rep_name)}</span></button>
<label class="voice">Voice <select id="voice" aria-label="The rep's voice">${VOICES.map((v) => `<option${v === biz.voice ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
<label class="check small" style="margin:0 0 0 auto"><input type="checkbox" id="dry"> Practice: nothing is saved or emailed</label></div>
<div class="row spread" style="margin:0 0 8px"><span class="small muted" id="status">${lean ? '' : 'Press the button, allow the microphone, and talk the way a caller would. Hang up when you are done.'}</span>
<span class="meters" id="meters" style="display:none"><span>You<span class="meter"><b id="m-you"></b></span></span><span>${esc(biz.rep_name)}<span class="meter"><b id="m-rep"></b></span></span></span></div>
<div class="chat" id="chat" aria-live="polite"></div>
<div class="tries" id="tries">${asks.map((a) => `<button type="button" class="ghost">${esc(a)}</button>`).join('')}</div>
<form class="say" id="sayform"><input type="text" id="say" placeholder="Or type what a caller would say" autocomplete="off"><button id="send" class="ghost">Send</button></form>
<div class="row spread" style="margin-top:8px"><span class="small muted">The voice you pick is the voice callers hear, here and on the phone.</span><button type="button" class="link" id="again">Start a new call</button></div>
</div>
<aside class="card trail"><div class="row spread" style="margin-bottom:6px"><span class="micro">What ${esc(biz.rep_name)} did on this call</span><a class="small muted" href="/b/${esc(biz.id)}/actions">Actions</a></div>
<div id="trail"><div class="none">Nothing yet. Every action shows up here as it happens: what was looked up, written, emailed or sent to your systems. Open a line to see the data.</div></div></aside></div>`;
}

function tryClient() {
  const $ = (id) => document.getElementById(id);
  const box = $('try'), biz = box.dataset.biz, chat = $('chat'), hint = $('say').placeholder, idle = $('status').textContent, label = $('talk').querySelector('span');
  let callId = null, busy = false, pc = null, dc = null, stream = null, audio = null, pending = 0, lines = {}, since = 0, clock = null, sound = null, seen = 0, shown = null, watch = null;
  const handled = new Set();

  const status = (t) => { $('status').textContent = t || ''; };
  const add = (role, text) => { const d = document.createElement('div'); d.className = `msg ${role}`; d.textContent = text; chat.appendChild(d); chat.scrollTop = chat.scrollHeight; return d; };
  const did = (name, result) => {
    const r = result || {}; let text = name, ok = true;
    if (name === 'check_availability') { ok = Boolean(r.available); text = ok ? `calendar · ${r.slots.length} free` : `calendar · ${String(r.reason || 'nothing free').replace(/_/g, ' ')}`; }
    else if (name === 'book_appointment') { ok = Boolean(r.booked); text = ok ? `booked · ${r.when}` : `not booked · ${String(r.reason || '').replace(/_/g, ' ')}`; }
    else if (name === 'take_message') { ok = Boolean(r.saved); text = ok ? 'message saved and emailed' : `message not saved · ${String(r.reason || '').replace(/_/g, ' ')}`; }
    else if (name === 'request_human') { ok = Boolean(r.transfer); text = ok ? 'transfer to the office' : 'no person available'; }
    if (r.practice && ok && name !== 'request_human') text += ' (practice)';
    const d = document.createElement('div'); d.className = `did${ok ? '' : ' no'}`; d.textContent = `${ok ? '✓' : '·'} ${text}`; chat.appendChild(d); chat.scrollTop = chat.scrollHeight;
  };
  const post = (path, body, raw) => fetch(`/api/b/${biz}${path}`, { method: 'POST', headers: { 'content-type': raw ? 'application/sdp' : 'application/json' }, body: raw ? body : JSON.stringify(body) });
  // the panel beside the call: every line of the call's trail, the newest at the bottom
  const trailBox = $('trail'), nothing = trailBox.innerHTML;
  async function seeTrail(id) {
    id = typeof id === 'string' ? id : callId; if (!id) return;
    if (id !== shown) { shown = id; seen = 0; trailBox.innerHTML = ''; }
    try {
      const j = await (await fetch(`/api/b/${biz}/trail?call=${id}&after=${seen}`)).json();
      for (const e of j.items || []) { if (id !== shown) return; seen = e.id; trailBox.insertAdjacentHTML('beforeend', fxHtml(e)); trailBox.parentNode.scrollTop = trailBox.parentNode.scrollHeight; }
    } catch (e) { /* the next look gets it */ }
  }
  const reset = () => { shown = null; trailBox.innerHTML = nothing; stopVoice(); callId = null; chat.innerHTML = ''; add('rep', box.dataset.greeting); $('tries').style.display = ''; status(idle); };

  // ---- typing
  async function send(text) {
    text = String(text || '').trim();
    if (!text || busy || pc) return; // on a voice call the caller speaks: a typed line would be answered in writing only, not aloud
    busy = true; $('send').disabled = true; $('tries').style.display = 'none';
    add('caller', text); const wait = add('rep', '…');
    try {
      const r = await post('/chat', { call_id: callId, text, dry: $('dry').checked });
      const j = await r.json();
      wait.remove();
      if (j.error) add('rep', j.error).style.color = 'var(--red)';
      else { callId = j.call_id; for (const t of j.tools || []) did(t.name, t.result); add('rep', j.reply); seeTrail(); }
    } catch (e) { wait.remove(); add('rep', 'That did not go through. Try again.').style.color = 'var(--red)'; }
    busy = false; $('send').disabled = false; $('say').focus();
  }

  // ---- talking
  const log = (role, text) => { if (callId && text.trim()) post('/voice/lines', { call_id: callId, lines: [{ role, text }] }).catch(() => {}); };
  const flush = (role) => { if (lines[role]) log(role, lines[role].el.textContent); delete lines[role]; };
  // One bubble per stretch of speech of one side. What the caller said is written out a moment late, while the rep already answers,
  // so each side keeps its own open bubble until it has been quiet for a moment.
  const heard = (role, delta) => {
    if (!delta) return;
    let l = lines[role];
    if (!l || Date.now() - l.at > 2500) { if (!delta.trim()) return; flush(role); l = lines[role] = { el: add(role, '') }; }
    l.el.textContent += (/[.!?]$/.test(l.el.textContent) && !/^\s/.test(delta) ? ' ' : '') + delta; l.at = Date.now(); chat.scrollTop = chat.scrollHeight;
  };
  // a bar that moves with a voice: proof that the microphone hears you and that the rep is speaking
  function meter(src, bar) {
    try {
      sound = sound || new (window.AudioContext || window.webkitAudioContext)();
      const an = sound.createAnalyser(); an.fftSize = 256; sound.createMediaStreamSource(src).connect(an);
      const buf = new Uint8Array(an.fftSize), mine = pc;
      const tick = () => { if (pc !== mine) { bar.style.width = '0'; return; } an.getByteTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128)); bar.style.width = `${Math.min(100, peak * 2.5)}%`; requestAnimationFrame(tick); };
      tick();
    } catch (e) { /* no meter, the call goes on */ }
  }
  async function tool(item) {
    if (!item.call_id || handled.has(item.call_id)) return;
    handled.add(item.call_id); pending++;
    let result;
    try {
      let args = {}; try { args = JSON.parse(item.arguments || '{}'); } catch (e) { /* none */ }
      result = await (await post('/voice/tool', { call_id: callId, name: item.name, args })).json();
    } catch (e) { result = { ok: false, error: 'internal_error' }; }
    did(item.name, result); seeTrail();
    if (dc && dc.readyState === 'open') {
      dc.send(JSON.stringify({ type: 'response.item.create', item: { type: 'function_call_output', call_id: item.call_id, output: JSON.stringify(result) } }));
      pending--;
      if (!pending) dc.send(JSON.stringify({ type: 'response.create' })); // only when every call of the batch has its result
    } else pending--;
  }
  function onEvent(m) {
    let e; try { e = JSON.parse(m.data); } catch (err) { return; }
    if (e.type === 'session.started') { status('You are on the call. Just talk.'); dc.send(JSON.stringify({ type: 'session.commentary.append', delegation_id: null, content: box.dataset.greeting })); }
    else if (e.type === 'session.input_transcript.delta') heard('caller', e.delta);
    else if (e.type === 'session.output_transcript.delta') heard('rep', e.delta);
    else if (e.type === 'response.event' && e.event && e.event.type === 'response.output_item.done' && e.event.item && e.event.item.type === 'function_call') tool(e.event.item);
    else if (e.type === 'session.closed') stopVoice('The call ended.');
    else if (e.type === 'error') status((e.error && e.error.message) || 'The voice session reported an error.');
  }
  async function startVoice() {
    $('talk').disabled = true; status('Connecting…'); $('tries').style.display = 'none';
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('this browser gives no microphone to this page');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      pc = new RTCPeerConnection();
      audio = document.createElement('audio'); audio.autoplay = true; audio.playsInline = true; audio.style.display = 'none'; document.body.appendChild(audio);
      pc.ontrack = (ev) => { audio.srcObject = ev.streams[0]; audio.play().catch(() => {}); meter(ev.streams[0], $('m-rep')); };
      pc.addTrack(stream.getTracks()[0], stream);
      dc = pc.createDataChannel('oai-events'); dc.onmessage = onEvent;
      pc.onconnectionstatechange = () => { if (pc && ['failed', 'disconnected', 'closed'].includes(pc.connectionState)) stopVoice('The call dropped.'); };
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      const r = await post(`/voice/session${$('dry').checked ? '?dry=1' : ''}`, offer.sdp, true);
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.detail || j.error || `HTTP ${r.status}`); }
      callId = r.headers.get('x-call-id'); chat.innerHTML = ''; lines = {};
      await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
      $('talk').classList.add('on'); $('talk').disabled = false; $('voice').disabled = true; $('meters').style.display = '';
      since = Date.now(); const show = () => { const s = Math.floor((Date.now() - since) / 1000); label.textContent = `Hang up · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }; show(); clock = setInterval(show, 1000);
      $('say').disabled = $('send').disabled = true; $('say').placeholder = 'On a call: speak. Hang up to type.';
      meter(stream, $('m-you')); watch = setInterval(seeTrail, 3000);
    } catch (e) { stopVoice(e.name === 'NotAllowedError' ? 'The microphone was not allowed. Allow it for this page in the browser, then press the button again.' : e.name === 'NotFoundError' ? 'No microphone was found on this computer.' : `Could not start the call: ${e.message}`); }
  }
  function stopVoice(text) {
    flush('caller'); flush('rep');
    if (callId && (pc || dc)) post('/voice/lines', { call_id: callId, lines: [], end: true }).catch(() => {});
    if (dc) { try { dc.close(); } catch (e) { /* closed */ } }
    if (pc) { try { pc.close(); } catch (e) { /* closed */ } }
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (audio) { audio.srcObject = null; audio.remove(); }
    clearInterval(clock); clearInterval(watch);
    const was = Boolean(pc), last = callId; pc = null; dc = null; stream = null; audio = null; pending = 0; handled.clear();
    if (was && last) setTimeout(() => seeTrail(last), 1500); // what the end of the call set off
    if (was) callId = null; // the next thing typed is a new call
    $('talk').classList.remove('on'); $('talk').disabled = false; label.textContent = `Talk to ${box.dataset.rep}`; $('voice').disabled = false; $('meters').style.display = 'none';
    $('say').disabled = $('send').disabled = false; $('say').placeholder = hint;
    if (text !== undefined) status(text);
  }

  $('sayform').addEventListener('submit', (e) => { e.preventDefault(); const v = $('say').value; $('say').value = ''; send(v); });
  $('tries').addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') send(e.target.textContent); });
  $('talk').addEventListener('click', () => (pc ? stopVoice('You hung up. Press the button to call again.') : startVoice()));
  $('again').addEventListener('click', reset);
  // a voice is set when a call starts: pick, then talk
  $('voice').addEventListener('change', async () => {
    const v = $('voice').value;
    try { const j = await (await post('/voice', { voice: v })).json(); status(j.ok ? `Saved. Press the button to hear ${box.dataset.rep} as ${v[0].toUpperCase()}${v.slice(1)}.` : (j.error || 'That voice was not saved.')); } catch (e) { status('That voice was not saved. Try again.'); }
  });
  add('rep', box.dataset.greeting);
}

export const tryScript = `const fxHtml=${fxHtml};(${tryClient})()`;
