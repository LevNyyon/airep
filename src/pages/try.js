// The place where an owner meets the rep: type to it (the backend model alone, POST /api/b/<id>/chat) or talk to it (GPT-Live over
// WebRTC). Both run the same tools on the server. The key never reaches the browser:
// the page sends its WebRTC offer to us, and the voice model's tool calls come back through the page to /voice/tool.
import { esc } from '../lib/ui.js';
import { greetingOf } from '../lib/agent.js';

export function tryWidget(biz) {
  const asks = biz.booking === 'book'
    ? ['When can I come in? Mornings are best.', 'What are your hours?', 'I need to leave a message.', 'Can I talk to a person?']
    : ['Can I get an appointment this week?', 'What are your hours?', 'I need to leave a message.', 'Can I talk to a person?'];
  return `<div class="card" id="try" data-biz="${esc(biz.id)}" data-greeting="${esc(greetingOf(biz))}">
<div class="row spread"><span class="micro">A call with ${esc(biz.rep_name)}</span><label class="check small" style="margin:0"><input type="checkbox" id="dry"> Practice: nothing is saved or emailed</label></div>
<div class="chat" id="chat" aria-live="polite"></div>
<div class="tries" id="tries">${asks.map((a) => `<button type="button" class="ghost">${esc(a)}</button>`).join('')}</div>
<form class="say" id="sayform"><input type="text" id="say" placeholder="Type what a caller would say" autocomplete="off"><button id="send">Send</button><button type="button" class="ghost" id="talk">Talk</button></form>
<div class="row spread" style="margin-top:8px"><span class="small muted" id="status"></span><button type="button" class="link" id="again">Start a new call</button></div>
</div>`;
}

function tryClient() {
  const $ = (id) => document.getElementById(id);
  const box = $('try'), biz = box.dataset.biz, chat = $('chat');
  let callId = null, busy = false, pc = null, dc = null, stream = null, audio = null, pending = 0, line = null;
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
  const reset = () => { stopVoice(); callId = null; chat.innerHTML = ''; add('rep', box.dataset.greeting); $('tries').style.display = ''; status(''); };

  // ---- typing
  async function send(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    if (dc && dc.readyState === 'open') { // in a voice call, typing is what the caller said
      add('caller', text); log('caller', text);
      dc.send(JSON.stringify({ type: 'response.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } }));
      dc.send(JSON.stringify({ type: 'response.create' }));
      return;
    }
    busy = true; $('send').disabled = true; $('tries').style.display = 'none';
    add('caller', text); const wait = add('rep', '…');
    try {
      const r = await post('/chat', { call_id: callId, text, dry: $('dry').checked });
      const j = await r.json();
      wait.remove();
      if (j.error) add('rep', j.error).style.color = 'var(--red)';
      else { callId = j.call_id; for (const t of j.tools || []) did(t.name, t.result); add('rep', j.reply); }
    } catch (e) { wait.remove(); add('rep', 'That did not go through. Try again.').style.color = 'var(--red)'; }
    busy = false; $('send').disabled = false; $('say').focus();
  }

  // ---- talking
  const log = (role, text) => { if (callId && text.trim()) post('/voice/lines', { call_id: callId, lines: [{ role, text }] }).catch(() => {}); };
  const heard = (role, delta) => { // one bubble per stretch of speech of one side
    if (!delta) return;
    if (!line || line.role !== role) { if (line) log(line.role, line.el.textContent); line = { role, el: add(role, '') }; }
    line.el.textContent += delta; chat.scrollTop = chat.scrollHeight;
  };
  async function tool(item) {
    if (!item.call_id || handled.has(item.call_id)) return;
    handled.add(item.call_id); pending++;
    let result;
    try {
      let args = {}; try { args = JSON.parse(item.arguments || '{}'); } catch (e) { /* none */ }
      result = await (await post('/voice/tool', { call_id: callId, name: item.name, args })).json();
    } catch (e) { result = { ok: false, error: 'internal_error' }; }
    did(item.name, result);
    if (dc && dc.readyState === 'open') {
      dc.send(JSON.stringify({ type: 'response.item.create', item: { type: 'function_call_output', call_id: item.call_id, output: JSON.stringify(result) } }));
      pending--;
      if (!pending) dc.send(JSON.stringify({ type: 'response.create' })); // only when every call of the batch has its result
    } else pending--;
  }
  function onEvent(m) {
    let e; try { e = JSON.parse(m.data); } catch (err) { return; }
    if (e.type === 'session.started') { status('Connected. Say hello.'); dc.send(JSON.stringify({ type: 'session.commentary.append', delegation_id: null, content: box.dataset.greeting })); }
    else if (e.type === 'session.input_transcript.delta') heard('caller', e.delta);
    else if (e.type === 'session.output_transcript.delta') heard('rep', e.delta);
    else if (e.type === 'response.event' && e.event && e.event.type === 'response.output_item.done' && e.event.item && e.event.item.type === 'function_call') tool(e.event.item);
    else if (e.type === 'session.closed') stopVoice('The call ended.');
    else if (e.type === 'error') status((e.error && e.error.message) || 'The voice session reported an error.');
  }
  async function startVoice() {
    $('talk').disabled = true; status('Connecting…'); $('tries').style.display = 'none';
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      pc = new RTCPeerConnection();
      audio = document.createElement('audio'); audio.autoplay = true;
      pc.ontrack = (ev) => { audio.srcObject = ev.streams[0]; };
      pc.addTrack(stream.getTracks()[0], stream);
      dc = pc.createDataChannel('oai-events'); dc.onmessage = onEvent;
      pc.onconnectionstatechange = () => { if (pc && ['failed', 'disconnected', 'closed'].includes(pc.connectionState)) stopVoice('The call dropped.'); };
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      const r = await post(`/voice/session${$('dry').checked ? '?dry=1' : ''}`, offer.sdp, true);
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || `HTTP ${r.status}`); }
      callId = r.headers.get('x-call-id'); chat.innerHTML = ''; line = null;
      await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
      $('talk').textContent = 'Hang up'; $('talk').disabled = false;
    } catch (e) { stopVoice(e.name === 'NotAllowedError' ? 'The microphone was not allowed.' : `Could not start the call: ${e.message}`); }
  }
  function stopVoice(text) {
    if (line) { log(line.role, line.el.textContent); line = null; }
    if (callId && (pc || dc)) post('/voice/lines', { call_id: callId, lines: [], end: true }).catch(() => {});
    if (dc) { try { dc.close(); } catch (e) { /* closed */ } }
    if (pc) { try { pc.close(); } catch (e) { /* closed */ } }
    if (stream) stream.getTracks().forEach((t) => t.stop());
    const was = Boolean(pc); pc = null; dc = null; stream = null; pending = 0; handled.clear();
    if (was) callId = null; // the next thing typed is a new call
    $('talk').textContent = 'Talk'; $('talk').disabled = false;
    if (text !== undefined) status(text);
  }

  $('sayform').addEventListener('submit', (e) => { e.preventDefault(); const v = $('say').value; $('say').value = ''; send(v); });
  $('tries').addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') send(e.target.textContent); });
  $('talk').addEventListener('click', () => (pc ? stopVoice('You hung up.') : startVoice()));
  $('again').addEventListener('click', reset);
  add('rep', box.dataset.greeting);
}

export const tryScript = `(${tryClient})()`;
