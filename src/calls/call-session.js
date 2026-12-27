// CallSession: one Durable Object per phone call, addressed by OpenAI's session id, so two calls never share state.
// It attaches to the call's sideband WebSocket (events only, the audio goes carrier to OpenAI), makes the rep
// greet first, runs the rep's tool calls with the same code the typed chat uses, keeps every line, transfers with a SIP REFER
// when request_human granted it, and emails the owner the call when it ends.
// Built the way OpenAI's SIP calls work, and not yet proven on a live line (README, "Connect a phone number").
import openai from '../gateways/openai.js';
import mailer from '../gateways/mailer.js';
import { runTool, greetingOf } from '../lib/agent.js';
import { getBiz, one, all, run, now, logTurn } from '../lib/store.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_MINUTES = 20;

export class CallSession {
  constructor(state, env) { this.state = state; this.env = env; this.handled = new Set(); this.pending = 0; this.line = null; }

  async fetch(req) {
    const { session_id, business_id, caller } = await req.json();
    const biz = await getBiz(this.env, business_id);
    const call = await one(this.env, 'SELECT * FROM calls WHERE id = ?', session_id);
    if (!biz || !call) return json({ error: 'callsession: unknown call' }, 404);
    const a = await openai.call(this.env, { op: 'attach', session_id });
    if (a.error) return json({ error: a.error }, 502);
    this.sid = session_id; this.ws = a.socket;
    this.ctx = { biz, call, channel: 'phone', caller: caller || '', dry: false, get now() { return new Date(); } };
    this.ws.addEventListener('message', (m) => this.on(m.data).catch((e) => console.error('call', this.sid, e && e.message)));
    this.ws.addEventListener('close', () => this.finish());
    this.ws.addEventListener('error', () => this.finish());
    await this.state.storage.put('sid', session_id);
    await this.state.storage.setAlarm(Date.now() + MAX_MINUTES * 60000);
    return json({ ok: true });
  }

  send(o) { try { this.ws.send(JSON.stringify(o)); } catch { /* the call is gone */ } }

  async on(data) {
    let e; try { e = JSON.parse(data); } catch { return; }
    if (e.type === 'session.started') this.send({ type: 'session.commentary.append', delegation_id: null, content: greetingOf(this.ctx.biz) });
    else if (e.type === 'session.input_transcript.delta') this.heard('caller', e.delta);
    else if (e.type === 'session.output_transcript.delta') this.heard('rep', e.delta);
    else if (e.type === 'response.event' && e.event && e.event.type === 'response.output_item.done' && e.event.item && e.event.item.type === 'function_call') await this.tool(e.event.item);
    else if (e.type === 'session.closed') await this.finish();
    else if (e.type === 'error') console.error('openai call error', this.sid, JSON.stringify(e.error || e).slice(0, 300));
  }

  // one log line per stretch of speech of one side
  heard(role, delta) {
    if (!delta) return;
    if (this.line && this.line.role !== role) this.flush();
    this.line = this.line || { role, text: '' };
    this.line.text += delta;
  }
  flush() {
    const l = this.line; this.line = null;
    if (l && l.text.trim()) this.state.waitUntil(logTurn(this.env, this.sid, l.role, l.text.trim()).catch(() => {}));
  }

  async tool(item) {
    if (!item.call_id || this.handled.has(item.call_id)) return; // the same call can be reported twice
    this.handled.add(item.call_id); this.pending++; this.flush();
    let args = {}; try { args = JSON.parse(item.arguments || '{}'); } catch { /* none */ }
    const result = await runTool(this.env, this.ctx, item.name, args);
    this.send({ type: 'response.item.create', item: { type: 'function_call_output', call_id: item.call_id, output: JSON.stringify(result) } });
    this.pending--;
    if (!this.pending) this.send({ type: 'response.create' }); // the backend goes on only when every call of the batch has its result
    if (item.name === 'request_human' && result.transfer) this.state.waitUntil(this.transfer());
  }

  // after "connecting you" was said. TRANSFER_URI: tel:{number} when the carrier takes a REFER itself, sip:{number}@<relay> behind a relay.
  async transfer() {
    await sleep(6000);
    if (this.done) return;
    const number = `+${String(this.ctx.biz.phone).replace(/\D/g, '').replace(/^(\d{10})$/, '1$1')}`;
    const r = await openai.call(this.env, { op: 'refer', session_id: this.sid, target_uri: String(this.env.TRANSFER_URI || 'tel:{number}').replace('{number}', number) });
    if (!r.error) return;
    console.error('refer', this.sid, r.error);
    await run(this.env, "UPDATE calls SET outcome = '' WHERE id = ?", this.sid).catch(() => {});
    this.send({ type: 'session.commentary.append', delegation_id: null, content: 'The line to the office did not connect. Say so, and offer to take a message.' });
    this.send({ type: 'response.create' });
  }

  async finish() {
    if (this.done) return;
    this.done = true; this.flush();
    try { this.ws.close(); } catch { /* closed */ }
    const env = this.env, { biz } = this.ctx;
    await run(env, 'UPDATE calls SET ended_at = ? WHERE id = ?', now(), this.sid).catch(() => {});
    await this.state.storage.deleteAll().catch(() => {});
    if (!biz.notify_every_call || !(biz.notify_email || biz.owner_email)) return;
    await sleep(500); // the last line is on its way to the table
    const call = await one(env, 'SELECT * FROM calls WHERE id = ?', this.sid);
    const turns = await all(env, "SELECT role, text FROM turns WHERE call_id = ? AND role != 'tool' ORDER BY id", this.sid);
    if (!turns.length) return;
    const did = { booked: 'an appointment was booked', message: 'a message was taken', request: 'a request was taken', transfer: 'transferred to the office' }[call.outcome] || 'answered';
    await mailer.call(env, { to: biz.notify_email || biz.owner_email, subject: `Call from ${call.caller || 'a hidden number'}: ${did}`, label: 'Phone call', heading: `${call.caller || 'A caller'}: ${did}`,
      paras: [turns.map((t) => `${t.role === 'caller' ? 'Caller' : biz.rep_name}: ${t.text}`).join('\n').slice(0, 6000)], button: { label: 'Open the dashboard', url: `${env.BASE_URL}/b/${biz.id}` } });
  }

  // the longest a call may run
  async alarm() {
    const sid = this.sid || await this.state.storage.get('sid');
    if (sid) await openai.call(this.env, { op: 'hangup', session_id: sid });
    if (this.ctx) await this.finish();
  }
}
