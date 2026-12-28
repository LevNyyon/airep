// AI Rep: the one Worker. Routes only: every page is built in src/pages, the agent lives in src/lib/agent.js.
//   public      /start (the install key)  /signin, /login, /in (a link by email)  /out  /confirm  /health  /openai/webhook
//               /phone (the guide for a spare Android phone as the line)   /phone/link (what the phone's camera opens from Setup)
//   signed in   /app (opens the business, or the list when there are several)  /app/all (the list)  /b/<id>  /b/<id>/setup  /b/<id>/knowledge  /b/<id>/actions  /b/<id>/try  and the forms they post
//   the rep     POST /api/b/<id>/chat (typed)   /voice/session, /voice/tool, /voice/lines (browser voice)   /voice (choose the rep's voice)
//   machines    PUT /api/b/<id> (x-airep-key = the install key: the text test suite writes its demo businesses)
//   a phone line  x-airep-line = a business's line code: POST /api/b/<id>/line/hello, /bye, /list, /move and the three voice doors, nothing else
//               (the operator makes the code: POST /api/b/<id>/line/code, or the button in Setup; GET /api/b/<id>/line says how the line is)
import openai from './gateways/openai.js';
import mailer from './gateways/mailer.js';
import { who, keyLogin, sendLink, redeem, cleanEmail, operators, sendNotifyLink, confirmNotify } from './lib/auth.js';
import { one, all, run, now, uid, getBiz, getFacts, logTurn, openCall, callsToday } from './lib/store.js';
import { readSite, distill } from './lib/site.js';
import { turn, runTool, voiceSession, readFeed, nextFree, VOICES, PRODUCT, EVENTS, TOOLS, callEnded, greetingOf } from './lib/agent.js';
import { getActions, parseSpec, seal, runAction, trail, specOf } from './lib/connect.js';
import { validTz } from './lib/time.js';
import { verifyWebhook } from './lib/webhook-sig.js';
import { landingPage } from './lib/landing.js';
import { setupPage, lineState } from './pages/setup.js';
import { overviewPage, knowledgePage, tryPage, listPage, notePage, startPage, signinPage } from './pages/app.js';
import { actionsPage } from './pages/actions.js';
import { phonePage, linkPage } from './pages/phone.js';
import { go } from './lib/ui.js';
import { openaiKey, setOpenaiKey, keyState } from './lib/keys.js';

export { CallSession } from './calls/call-session.js';

const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...headers } });
const page = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
// One install is one business, unless its operator adds more. The text suite's demo businesses (ids demo-...) are fixtures, not
// somebody's business: nothing a person picks a business from shows them. They still open by their address.
const REAL = "id NOT LIKE 'demo-%'";
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
// the daily ceilings on model time one business can spend from the browser, so a mistake or a guest cannot run up the OpenAI bill
// line: the calls a business's own phone line answers in a day. One phone holds one call at a time, so this is far above a busy office
const CAP = { text: 100, web: 30, turns: 40, site: 10, line: 300 };
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))))].map((x) => x.toString(16).padStart(2, '0')).join('');
// A new line code for a business: the address of its doors, then # and a secret. Only the secret's hash is kept, so the code is shown
// once; a new one stops the old one at once.
async function newLineCode(env, biz) {
  const t = (uid() + uid()).replace(/-/g, '');
  await run(env, "UPDATE businesses SET line_code = ?, line_device = '', line_seen_at = '' WHERE id = ?", await sha(t), biz.id);
  return `${env.BASE_URL}/api/b/${biz.id}#${t}`;
}
const lineOff = (env, biz) => run(env, "UPDATE businesses SET line_code = '', line_device = '', line_seen_at = '' WHERE id = ?", biz.id);
// The phone of one business answers for another from now on. The phone keeps its code: the code decides the business, not the address
// the phone calls, so nothing has to be done on the phone. A phone that was on the business it moves to is cut off.
async function moveLine(env, from, to) {
  const a = from !== to && await one(env, "SELECT line_code, line_device, line_seen_at FROM businesses WHERE id = ? AND line_code != ''", from);
  if (!a || !await one(env, 'SELECT 1 x FROM businesses WHERE id = ?', to)) return false;
  await env.DB.batch([env.DB.prepare('UPDATE businesses SET line_code = ?, line_device = ?, line_seen_at = ? WHERE id = ?').bind(a.line_code, a.line_device, a.line_seen_at, to),
    env.DB.prepare("UPDATE businesses SET line_code = '', line_device = '', line_seen_at = '' WHERE id = ?").bind(from)]);
  return true;
}

// hours as the model or a form gave them -> only days with a real opening and closing time
function cleanHours(h) {
  const out = {};
  for (const d of DAYS) { const v = h && h[d]; if (Array.isArray(v) && CLOCK.test(v[0]) && CLOCK.test(v[1]) && v[0] < v[1]) out[d] = [v[0], v[1]]; }
  return out;
}
const e164 = (s) => { const d = String(s || '').replace(/\D/g, ''); return d ? `+${d.length === 10 ? `1${d}` : d}` : ''; };
const sipNumber = (headers, names) => {
  for (const n of names) { const h = (headers || []).find((x) => String(x.name).toLowerCase() === n); const m = h && /(?:sip:|tel:|^)\+?(\d{7,15})/.exec(String(h.value)); if (m) return m[1]; }
  return '';
};
const modelDown = (e) => (/OPENAI_API_KEY/.test(e) ? 'The rep is not connected to its model yet.' : 'The rep could not answer just now. Try again.');

async function readWebsite(env, biz, address) {
  // a read is a model call: counted like a call (channel site)
  if (await callsToday(env, biz.id, 'site') >= CAP.site) return { error: 'That is enough website reading for one day. Try again tomorrow, or add facts by hand.' };
  await openCall(env, biz, { channel: 'site' });
  const r = await readSite(address);
  if (r.error) return r;
  const d = await distill(env, r.pages);
  const at = now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM facts WHERE business_id = ? AND source = 'website'").bind(biz.id),
    ...d.facts.map((f) => env.DB.prepare("INSERT INTO facts (business_id, topic, text, source, created_at) VALUES (?,?,?,'website',?)").bind(biz.id, f.topic, f.text, at)),
  ]);
  const hours = cleanHours(d.hours); const first = biz.step <= 2; // the first read also fills in the business
  await run(env, 'UPDATE businesses SET website = ?, site_read_at = ?, name = ?, kind = ?, phone = ?, address = ?, hours = ?, step = MAX(step, 2) WHERE id = ?',
    new URL(r.pages[0].url).origin, at, biz.name || String(d.name || '').slice(0, 120), biz.kind || String(d.kind || '').slice(0, 60), biz.phone || String(d.phone || '').slice(0, 40), biz.address || String(d.address || '').slice(0, 200),
    JSON.stringify(first && Object.keys(hours).length ? hours : biz.hours), biz.id);
  return { n: d.facts.length, pages: r.pages.length, rough: d.rough };
}

async function saveStep(env, user, biz, n, f) {
  const to = (step, q = '') => go(`/b/${biz.id}/setup?step=${step}${q}`);
  const back = async (ctx) => page(setupPage(await getBiz(env, biz.id), n, { user, facts: n === 1 ? await getFacts(env, biz.id) : [], host: new URL(env.BASE_URL).host, ...ctx }), 400);
  if (n === 1) {
    if (f.get('skip')) { await run(env, 'UPDATE businesses SET step = MAX(step, 2) WHERE id = ?', biz.id); return to(2); } // no website: the facts are typed in
    const r = await readWebsite(env, biz, f.get('website'));
    if (r.error) return back({ msg: r.error, bad: true });
    return to(1, `&msg=${encodeURIComponent(r.rough ? `Read ${r.pages} pages. We kept their text as it is; you can tidy the facts later.` : `Read ${r.pages} pages and wrote ${r.n} facts.`)}`);
  }
  if (n === 2) {
    const name = String(f.get('name') || '').trim().slice(0, 120); const tz = String(f.get('tz') || '');
    if (!name) return back({ msg: 'Give the business a name.', bad: true });
    const hours = cleanHours(Object.fromEntries(DAYS.map((d) => [d, f.get(`open_${d}`) ? [f.get(`from_${d}`), f.get(`to_${d}`)] : null])));
    await run(env, 'UPDATE businesses SET name = ?, kind = ?, phone = ?, address = ?, tz = ?, hours = ?, step = MAX(step, 3) WHERE id = ?', name, String(f.get('kind') || '').slice(0, 60), String(f.get('phone') || '').trim().slice(0, 40), String(f.get('address') || '').trim().slice(0, 200), validTz(tz) ? tz : biz.tz, JSON.stringify(hours), biz.id);
    return biz.step > 6 ? to(2, '&msg=Saved.') : to(3);
  }
  if (n === 3) {
    const mode = String(f.get('mode') || ''), slot = [15, 20, 30, 45, 60, 90].includes(+f.get('slot_min')) ? +f.get('slot_min') : 30;
    if (mode === 'request') { await run(env, "UPDATE businesses SET booking = 'request', calendar_url = '', slot_min = ?, step = MAX(step, 4) WHERE id = ?", slot, biz.id); return to(4); }
    if (mode === 'hours') { await run(env, "UPDATE businesses SET booking = 'book', calendar_url = '', slot_min = ?, step = MAX(step, 4) WHERE id = ?", slot, biz.id); return to(3); }
    let address;
    if (mode === 'google') { // a Google calendar that shows its busy times has its feed at an address made from its own address: nothing to copy
      const id = String(f.get('google') || '').trim().toLowerCase();
      if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(id)) return back({ tab: 'google', google: id, error: 'Write the Google address of the calendar, like name@gmail.com.' });
      address = `https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`;
      const r = await readFeed(address);
      if (r.error) return back(r.status === 404 ? { tab: 'google', google: id, closed: true } : { tab: 'google', google: id, error: r.error });
    } else {
      address = String(f.get(`url_${mode}`) || '').trim().replace(/^webcal:/i, 'https:');
      const r = await readFeed(address);
      if (r.error) return back({ tab: mode, error: r.error });
    }
    await run(env, "UPDATE businesses SET booking = 'book', calendar_url = ?, slot_min = ?, step = MAX(step, 4) WHERE id = ?", address, slot, biz.id);
    return to(3);
  }
  if (n === 4) {
    const email = cleanEmail(f.get('notify_email'));
    if (!email) return back({ msg: 'That is not an email address.', bad: true });
    const every = f.get('notify_every_call') ? 1 : 0, mails = f.get('mail_callers') ? 1 : 0;
    if (user.operator) { // their install, their word: no confirmation link, a test email instead
      const owner = String(f.get('owner_email') || '').trim() ? cleanEmail(f.get('owner_email')) : '';
      if (owner === null) return back({ msg: "The owner's sign in address is not an email address.", bad: true });
      await run(env, "UPDATE businesses SET notify_email = ?, notify_pending = '', owner_email = ?, notify_every_call = ?, mail_callers = ?, step = MAX(step, 5) WHERE id = ?", email, owner, every, mails, biz.id);
      const r = await mailer.call(env, { to: email, subject: `Test: the AI Rep of ${biz.name || 'your business'} reports here`, label: 'Test', heading: 'This is where your rep reports', paras: ['Messages, bookings and call summaries arrive at this address, the moment they happen.'], button: { label: 'Open the dashboard', url: `${env.BASE_URL}/b/${biz.id}` } });
      return to(4, r.error ? `&bad=1&msg=${encodeURIComponent(`Saved, but the test email did not go out: ${r.error}`)}` : `&msg=${encodeURIComponent(`Saved. A test email is on its way to ${email}.`)}`);
    }
    let q = '&msg=Saved.';
    if (email === user.email || email === biz.notify_email) await run(env, "UPDATE businesses SET notify_email = ?, notify_pending = '', notify_every_call = ?, mail_callers = ?, step = MAX(step, 5) WHERE id = ?", email, every, mails, biz.id);
    else {
      await run(env, 'UPDATE businesses SET notify_pending = ?, notify_every_call = ?, mail_callers = ?, step = MAX(step, 5) WHERE id = ?', email, every, mails, biz.id);
      const r = await sendNotifyLink(env, biz, email);
      q = r.url ? `&msg=${encodeURIComponent(`Dev: confirm link ${r.url}`)}` : '';
    }
    return to(4, q);
  }
  await run(env, 'UPDATE businesses SET rep_name = ?, greeting = ?, notes = ?, announce_ai = ?, step = MAX(step, 6) WHERE id = ?', String(f.get('rep_name') || '').trim().slice(0, 30) || 'Riley', String(f.get('greeting') || '').trim().slice(0, 240), String(f.get('notes') || '').trim().slice(0, 2000), f.get('announce_ai') ? 1 : 0, biz.id);
  return f.get('back') === 'rep' ? go(`/b/${biz.id}/try?msg=Saved.`) : to(5, '&msg=Saved.'); // saved on the rep's own page: back to it
}

// the rep's own doors: typed chat and browser voice
async function repApi(req, env, user, biz, path, url) {
  if (path === '/chat') {
    const b = await req.json().catch(() => ({})); const text = String(b.text || '').trim().slice(0, 1000);
    if (!text) return json({ error: 'Say something first.' }, 400);
    let call = b.call_id ? await one(env, "SELECT * FROM calls WHERE id = ? AND business_id = ? AND channel = 'text'", String(b.call_id), biz.id) : null;
    if (!call) {
      if (!user.machine && await callsToday(env, biz.id, 'text') >= CAP.text) return json({ error: 'That is the limit of test calls for today.' }, 429);
      call = await openCall(env, biz, { channel: 'text', dry: Boolean(b.dry), caller: user.machine ? String(b.caller || '') : '' });
    } else if ((await one(env, "SELECT COUNT(*) n FROM turns WHERE call_id = ? AND role = 'caller'", call.id)).n >= CAP.turns) return json({ error: 'This call is long enough. Start a new one.' }, 429);
    const at = user.machine && b.now ? new Date(b.now) : new Date(); // a fixed clock, for the test suite only
    const r = await turn(env, { biz, call, channel: 'text', caller: call.caller, dry: Boolean(call.dry), now: at, actions: await getActions(env, biz.id) }, await getFacts(env, biz.id), text);
    if (r.error) { console.error('chat', biz.id, r.error); return json({ error: modelDown(r.error), detail: user.operator ? r.error : undefined }, 502); }
    return json({ call_id: call.id, reply: r.reply, tools: r.tools });
  }
  const ch = user.line ? 'line' : 'web'; // a phone line's calls are counted and kept apart from the browser's test calls
  if (path === '/voice/session') {
    if (await callsToday(env, biz.id, ch) >= CAP[ch]) return json({ error: user.line ? 'That is the limit of calls for today.' : 'That is the limit of voice test calls for today.' }, 429);
    const sdp = await req.text();
    if (!sdp.startsWith('v=')) return json({ error: 'bad offer' }, 400);
    const caller = user.line ? String(req.headers.get('x-caller') || '').replace(/[^\d+]/g, '').slice(0, 16) : ''; // the number the phone saw, as it saw it
    const call = await openCall(env, biz, { channel: ch, dry: url.searchParams.get('dry') === '1', caller });
    const out = await openai.call(env, { op: 'webrtc', sdp, session: voiceSession(env, biz, await getFacts(env, biz.id), { channel: ch, caller, actions: await getActions(env, biz.id) }) });
    if (out.error) { console.error('voice', biz.id, out.error); return json({ error: modelDown(out.error), detail: user.operator ? out.error : undefined }, 502); }
    return new Response(out.sdp, { headers: { 'content-type': 'application/sdp', 'x-call-id': call.id } });
  }
  const b = await req.json().catch(() => ({}));
  if (path === '/voice') { // the voice of this business's rep, in the browser and on the phone
    const voice = String(b.voice || '').toLowerCase();
    if (!VOICES.includes(voice)) return json({ error: 'That is not one of the voices.' }, 400);
    await run(env, 'UPDATE businesses SET voice = ? WHERE id = ?', voice, biz.id);
    return json({ ok: true, voice });
  }
  if (path === '/line/code') { // the code a phone line signs in with. The operator's to make and to turn off
    if (!user.operator) return json({ error: 'Ask whoever runs this AI Rep.' }, 403);
    if (b.off) { await lineOff(env, biz); return json({ ok: true, off: true }); }
    if (b.from) return await moveLine(env, String(b.from), biz.id) ? json({ ok: true, moved: true }) : json({ error: 'That business has no phone line to move.' }, 404);
    return json({ ok: true, code: await newLineCode(env, biz) });
  }
  const call = await one(env, 'SELECT * FROM calls WHERE id = ? AND business_id = ? AND channel = ?', String(b.call_id || ''), biz.id, ch);
  if (!call) return json({ error: 'unknown call' }, 404);
  if (path === '/voice/tool') return json(await runTool(env, { biz, call, channel: ch, caller: call.caller || '', dry: Boolean(call.dry), now: new Date(), actions: await getActions(env, biz.id) }, String(b.name || ''), b.args || {}));
  if (path === '/voice/lines') {
    for (const l of (Array.isArray(b.lines) ? b.lines : []).slice(0, 20)) if (['caller', 'rep'].includes(l.role) && String(l.text || '').trim()) await logTurn(env, call.id, l.role, String(l.text).trim().slice(0, 2000));
    if (b.end && !call.ended_at) { // the end of the call, once: the workflows that hang on it
      await run(env, 'UPDATE calls SET ended_at = ? WHERE id = ?', now(), call.id);
      await callEnded(env, { biz, call, dry: Boolean(call.dry) }, { summary: Boolean(user.line) }).catch((e) => console.error('call end', e && e.message)); // a real line's call is reported like a phone call
    }
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

// A phone line's own way in (the Android phone that answers a business's calls). The header x-airep-line carries the code made for
// one business: it opens that business's hello and voice doors and nothing else, and its calls are the channel 'line'.
async function lineApi(req, env, url, p, m) {
  const at = m === 'POST' && /^\/api\/b\/([a-z0-9-]{3,40})(\/line\/(?:hello|bye|list|move)|\/voice\/(?:session|tool|lines))$/.exec(p);
  // the code decides the business, not the address: a phone that was moved to another business keeps calling the doors it knows
  const ok = at && await one(env, "SELECT id FROM businesses WHERE line_code != '' AND line_code = ?", await sha(req.headers.get('x-airep-line')));
  let biz = ok ? await getBiz(env, ok.id) : null;
  if (!biz) return json({ error: 'That line code does not open this.' }, 401);
  if (at[2] === '/line/bye') { await lineOff(env, biz); return json({ ok: true }); } // the phone disconnects itself: its code stops at once
  // the phone's own switch: the businesses it can answer for, and moving to one of them.
  // ponytail: a connected phone may move to any business of this install that is set up. Fine while the operator holds the phones;
  // when phones sit with different owners, give a code the list of businesses it may move between.
  const demo = biz.id.startsWith('demo-') ? 1 : 0; // a phone on a demo business (the line check) moves among the demos; a real phone never sees them
  if (at[2] === '/line/list') return json({ here: biz.id, businesses: (await all(env, "SELECT id, name, rep_name FROM businesses WHERE step > 5 AND (id LIKE 'demo-%') = ? ORDER BY name", demo)).map((x) => ({ id: x.id, name: x.name, rep_name: x.rep_name })) });
  if (at[2] === '/line/move') {
    const to = String((await req.json().catch(() => ({}))).to || '');
    if (to !== biz.id && !(await one(env, "SELECT 1 x FROM businesses WHERE id = ? AND step > 5 AND (id LIKE 'demo-%') = ?", to, demo) && await moveLine(env, biz.id, to))) return json({ error: 'There is no such business to move to.' }, 404);
    biz = await getBiz(env, to);
    return json({ id: biz.id, name: biz.name, rep_name: biz.rep_name, greeting: greetingOf(biz), doors: `${env.BASE_URL}/api/b/${biz.id}` });
  }
  if (!VOICES.includes(biz.voice)) biz.voice = env.VOICE;
  if (at[2] !== '/line/hello') return repApi(req, env, { line: true }, biz, at[2], url);
  // the phone says what it is and that it is there; it gets what it needs to open a call
  const b = await req.json().catch(() => ({})), s = (v, n) => String(v || '').replace(/[^\w .+()-]/g, '').slice(0, n);
  await run(env, 'UPDATE businesses SET line_device = ?, line_seen_at = ? WHERE id = ?', JSON.stringify({ device: s(b.device, 60), android: s(b.android, 12), mode: b.mode === 'real' ? 'real' : 'practice' }), now(), biz.id);
  return json({ id: biz.id, name: biz.name, rep_name: biz.rep_name, greeting: greetingOf(biz), doors: `${env.BASE_URL}/api/b/${biz.id}` });
}

// the Actions page of a business, with what it needs
async function actionsOf(env, user, biz, ctx) {
  const product = { ...PRODUCT, builtins: PRODUCT.builtins.map((b) => (b[0] === 'email_caller' && !biz.mail_callers ? [...b, { text: 'Off. Turn it on', href: `/b/${biz.id}/setup?step=4` }] : b)) };
  return actionsPage({ user, biz, product, events: EVENTS, actions: await getActions(env, biz.id), workflows: await all(env, 'SELECT * FROM workflows WHERE business_id = ? ORDER BY id', biz.id),
    tests: await all(env, "SELECT * FROM effects WHERE business_id = ? AND call_id = 'test' ORDER BY id DESC LIMIT 4", biz.id), ...ctx });
}

// OpenAI's incoming call webhook (a phone call arrived over SIP). Authenticated by OpenAI's signature. The dialed number picks
// the business; a number nobody owns is refused. A repeated delivery of the same call starts nothing.
async function webhook(req, env) {
  const body = await req.text(); const h = (n) => req.headers.get(n);
  if (!(await verifyWebhook({ secret: env.OPENAI_WEBHOOK_SECRET, id: h('webhook-id'), timestamp: h('webhook-timestamp'), signature: h('webhook-signature'), body }))) return json({ ok: false, error: 'bad signature' }, 401);
  let ev; try { ev = JSON.parse(body); } catch { return json({ ok: false, error: 'bad json' }, 400); }
  const d = ev.data || {};
  if (ev.type !== 'live.transport.incoming' || d.type !== 'sip' || !d.session_id) return json({ ok: true, ignored: ev.type });
  if (await one(env, 'SELECT id FROM calls WHERE id = ?', d.session_id)) return json({ ok: true, duplicate: true });
  const dialed = sipNumber(d.sip_headers, ['x-airep-did', 'x-dialed-number', 'to']), caller = sipNumber(d.sip_headers, ['p-asserted-identity', 'from']);
  const row = dialed && await one(env, "SELECT id FROM businesses WHERE line_status = 'live' AND substr(replace(line_number, '+', ''), -10) = ?", dialed.slice(-10));
  if (!row) { await openai.call(env, { op: 'reject', session_id: d.session_id, status_code: 404 }); return json({ ok: true, unknown_number: dialed }); }
  const biz = await getBiz(env, row.id);
  await openCall(env, biz, { id: d.session_id, channel: 'phone', caller: caller ? `+${caller}` : '' });
  const a = await openai.call(env, { op: 'accept', session_id: d.session_id, session: voiceSession(env, biz, await getFacts(env, biz.id), { channel: 'phone', caller: caller ? `+${caller}` : '', accept: true, actions: await getActions(env, biz.id) }) });
  if (a.error) return json({ ok: false, error: a.error }, 502);
  const r = await env.CALL_SESSION.get(env.CALL_SESSION.idFromName(d.session_id)).fetch('https://call/start', { method: 'POST', body: JSON.stringify({ session_id: d.session_id, business_id: biz.id, caller: caller ? `+${caller}` : '' }) });
  return r.ok ? json({ ok: true }) : json({ ok: false, error: 'call handler did not start' }, 502);
}

async function handle(req, env) {
  const url = new URL(req.url), p = url.pathname.replace(/\/+$/, '') || '/', m = req.method;
  if (p === '/health') return json({ ok: true, model: Boolean(await openaiKey(env)), phone: Boolean(env.OPENAI_WEBHOOK_SECRET) });
  if (p === '/openai/webhook' && m === 'POST') return webhook(req, env);
  if (p === '/phone' && m === 'GET') return page(phonePage('rep'));
  if (p === '/phone/link' && m === 'GET') return page(linkPage());
  if (req.headers.get('x-airep-line')) return lineApi(req, env, url, p, m);

  const user = await who(req, env);
  // a form or a call from another site never rides on somebody's cookie
  if (m !== 'GET' && user && !user.machine) { const o = req.headers.get('origin'); if (o && new URL(o).host !== url.host) return json({ error: 'cross site' }, 403); }

  // LANDING=1 is our own site (rep.nyyon.com), whose front page is the project's page. An install has no front page: it opens the app.
  if (p === '/' && m === 'GET') return env.LANDING ? page(landingPage({ user })) : go(user ? '/app' : '/signin');
  if (p === '/start') { // the install key, from the address the installer opened (the key sits after the #, so it is never sent in a GET)
    if (m !== 'POST') return page(startPage());
    const cookie = await keyLogin(env, (await req.formData().catch(() => new FormData())).get('key'));
    return cookie ? go('/app', { 'set-cookie': cookie }) : page(startPage('That is not the key of this install.'), 401);
  }
  if (p === '/signin' && m === 'GET') return user ? go('/app') : page(signinPage(url.searchParams.get('msg')));
  if (p === '/login' && m === 'POST') {
    const email = cleanEmail((await req.formData().catch(() => new FormData())).get('email'));
    if (!email) return go('/signin?msg=email');
    const r = await sendLink(env, email);
    if (r.error) console.error('login mail', r.error);
    return page(notePage({ title: 'Check your email', text: `If ${email} belongs to a business here, a sign in link is on its way. It works for 20 minutes.`, link: r.url ? { label: 'Dev: open the link', url: r.url } : null }));
  }
  if (p === '/in') {
    const cookie = await redeem(env, url.searchParams.get('t'));
    return cookie ? go('/app', { 'set-cookie': cookie }) : page(notePage({ title: 'That link is used up', text: 'Sign in links work once and for 20 minutes. Ask for a new one.', link: { label: 'Back', url: '/signin' } }), 400);
  }
  if (p === '/out') { if (user && user.token) await run(env, 'DELETE FROM logins WHERE token = ?', user.token); return go(env.LANDING ? '/' : '/signin', { 'set-cookie': 'rep=; Path=/; Max-Age=0' }); }
  if (p === '/confirm') {
    const ok = await confirmNotify(env, url.searchParams.get('t'));
    return page(notePage(ok ? { title: 'Confirmed', text: `Messages, bookings and call summaries now come to ${ok.email}.` } : { title: 'That link is used up', text: 'Ask for a new one from the Email step of the setup.' }), ok ? 200 : 400);
  }

  if (!user) return p.startsWith('/api/') ? json({ error: 'sign in first' }, 401) : go('/signin');

  if (p === '/api/openai' && m === 'GET') { // Settings, OpenAI: does the key work, and what it has left a minute. The operator only
    if (!user.operator) return json({ error: 'Ask whoever runs this AI Rep.' }, 403);
    return json(await openai.call(env, { op: 'check', model: env.BRAIN_MODEL, models: [env.LIVE_MODEL, env.BRAIN_MODEL] }));
  }
  if (p === '/app' || (p === '/app/all' && m === 'GET')) {
    const list = await all(env, `SELECT id, name, owner_email, step, line_status, line_number, line_code, line_device, line_seen_at FROM businesses WHERE ${REAL}${user.operator ? '' : ' AND owner_email = ?'} ORDER BY created_at DESC`, ...(user.operator ? [] : [user.email]));
    if (!user.operator && !list.length) return page(notePage({ title: 'Nothing here yet', text: 'No business is set up for your address. Ask whoever runs this AI Rep to add you as the owner of yours.', user }));
    // one business: there is nothing to choose, so it opens. The list (with "Add a business") is at /app/all
    if (list.length === 1 && p === '/app') return go(`/b/${list[0].id}${list[0].step <= 5 ? `/setup?step=${list[0].step}` : ''}`);
    if (list.length) return page(listPage({ user, list }));
  }
  if (p === '/app' || p === '/app/all' || (p === '/app/new' && m === 'POST')) { // the operator adds a business (the first one by itself)
    if (!user.operator || user.machine) return go('/app');
    const id = uid().replace(/-/g, '').slice(0, 12);
    await run(env, 'INSERT INTO businesses (id, owner_email, notify_email, created_at) VALUES (?,?,?,?)', id, user.email, user.email, now());
    return go(`/b/${id}/setup?step=1`);
  }

  // PUT /api/b/<id>: a machine writes a whole demo business with its facts (the text test suite)
  const seed = /^\/api\/b\/([a-z0-9-]{3,40})$/.exec(p);
  if (seed && m === 'PUT') {
    if (!user.machine) return json({ error: 'machines only' }, 403);
    const b = await req.json(); const id = seed[1];
    await env.DB.batch([
      env.DB.prepare('INSERT INTO businesses (id, owner_email, notify_email, created_at) VALUES (?,?,?,?) ON CONFLICT (id) DO NOTHING').bind(id, '', '', now()),
      env.DB.prepare('UPDATE businesses SET name = ?, kind = ?, phone = ?, address = ?, tz = ?, hours = ?, booking = ?, calendar_url = ?, slot_min = ?, rep_name = ?, greeting = ?, notes = ?, mail_callers = ?, step = 6 WHERE id = ?')
        .bind(b.name || '', b.kind || '', b.phone || '', b.address || '', validTz(b.tz) ? b.tz : 'America/New_York', JSON.stringify(cleanHours(b.hours)), b.booking === 'book' ? 'book' : 'request', b.calendar_url || '', b.slot_min || 30, b.rep_name || 'Riley', b.greeting || '', b.notes || '', b.mail_callers ? 1 : 0, id),
      env.DB.prepare('DELETE FROM facts WHERE business_id = ?').bind(id),
      ...(b.facts || []).map((f) => env.DB.prepare("INSERT INTO facts (business_id, topic, text, source, created_at) VALUES (?,?,?,'manual',?)").bind(id, f.topic, f.text, now())),
    ]);
    return json({ ok: true, id });
  }

  const at = /^(\/api)?\/b\/([a-z0-9-]{3,40})(\/.*)?$/.exec(p);
  if (!at) return page(notePage({ title: 'Nothing here', text: 'That page does not exist.', link: { label: 'Home', url: '/app' }, user }), 404);
  const biz = await getBiz(env, at[2]); const rest = at[3] || '';
  if (biz && !VOICES.includes(biz.voice)) biz.voice = env.VOICE; // nothing chosen yet: the install's voice
  if (!biz || !(user.operator || (user.email && biz.owner_email === user.email))) return at[1] ? json({ error: 'not found' }, 404) : page(notePage({ title: 'Nothing here', text: 'That business does not exist, or it is not yours.', link: { label: 'Home', url: '/app' }, user }), 404);
  // everything a call did, for the panel beside it
  if (at[1] && m === 'GET' && rest === '/trail') return json({ items: await trail(env, biz.id, String(url.searchParams.get('call') || ''), +url.searchParams.get('after') || 0) });
  if (at[1] && m === 'GET' && rest === '/line') return json(lineState(biz)); // how the phone line is, for the Setup page that waits for it
  if (at[1]) return m === 'POST' ? repApi(req, env, user, biz, rest, url) : json({ error: 'not found' }, 404);
  const home = `/b/${biz.id}`;
  // the businesses this person may open: the header's switch
  user.list = await all(env, `SELECT id, name, step FROM businesses WHERE ${REAL}${user.operator ? '' : ' AND owner_email = ?'} ORDER BY name`, ...(user.operator ? [] : [user.email]));

  if (m === 'GET') {
    if (rest === '') {
      const calls = await all(env, "SELECT * FROM calls WHERE business_id = ? AND channel != 'site' AND started_at > datetime('now','-30 days') ORDER BY started_at DESC LIMIT 40", biz.id);
      const turns = calls.length ? await all(env, `SELECT call_id, role, text, data FROM turns WHERE call_id IN (${calls.map(() => '?').join(',')}) ORDER BY id`, ...calls.map((c) => c.id)) : [];
      return page(overviewPage({ user, biz, calls, turns,
        messages: await all(env, 'SELECT * FROM messages WHERE business_id = ? AND done = 0 ORDER BY urgent DESC, created_at DESC LIMIT 50', biz.id),
        appts: await all(env, "SELECT * FROM appointments WHERE business_id = ? AND status = 'booked' AND end_at > ? ORDER BY start_at LIMIT 50", biz.id, now()),
        nFacts: (await one(env, 'SELECT COUNT(*) n FROM facts WHERE business_id = ?', biz.id)).n }));
    }
    if (rest === '/setup') {
      const asked = +url.searchParams.get('step');
      if (biz.step === 6 && (biz.line_code || biz.line_status !== 'none')) { await run(env, 'UPDATE businesses SET step = 7 WHERE id = ?', biz.id); biz.step = 7; } // it has a phone line: the last step is behind it
      // once setup is done the website lives on Knowledge and the rep on its own page; the rest are the settings, Business first
      if (biz.step > 6 && (asked === 1 || asked === 5)) return go(`${home}${asked === 1 ? '/knowledge' : '/try'}`);
      const step = Math.min(Math.max(1, asked || (biz.step > 6 ? 2 : Math.min(biz.step, 6))), biz.step > 6 && user.operator ? 7 : Math.min(biz.step, 6)); // 7 is Settings, OpenAI: the operator's
      if (step === 5 && biz.step === 5) { await run(env, 'UPDATE businesses SET step = 6 WHERE id = ?', biz.id); biz.step = 6; } // they met the rep: setup is done
      if (step === 6 && biz.step === 6) await run(env, 'UPDATE businesses SET step = 7 WHERE id = ?', biz.id); // they saw the phone line step: from the next visit on these pages are the settings
      let slots = null, error = null;
      if (step === 3 && biz.booking === 'book') { try { slots = await nextFree(env, biz); } catch (e) { error = e.message; } }
      // the phone line step: a phone that is on another business can be moved here with one press
      const ai = step === 7 ? { key: await keyState(env), live: env.LIVE_MODEL, brain: env.BRAIN_MODEL, used: await one(env, "SELECT COALESCE(SUM(channel IN ('phone', 'line')), 0) phone, COALESCE(SUM(channel = 'web'), 0) web, COALESCE(SUM(channel = 'text'), 0) text FROM calls WHERE started_at > datetime('now', '-30 days')") } : null;
      const others = step === 6 && user.operator ? await all(env, "SELECT id, name, line_code, line_device, line_seen_at FROM businesses WHERE id != ? AND line_code != ''", biz.id) : [];
      return page(setupPage(biz, step, { user, facts: step === 1 ? await getFacts(env, biz.id) : [], slots, error, others, ai, host: new URL(env.BASE_URL).host, way: url.searchParams.get('way'), msg: url.searchParams.get('msg'), bad: url.searchParams.get('bad') === '1' }));
    }
    if (rest === '/knowledge') return page(knowledgePage({ user, biz, facts: await getFacts(env, biz.id), msg: url.searchParams.get('msg') }));
    if (rest === '/try') return page(tryPage({ user, biz, msg: url.searchParams.get('msg') }));
    if (rest === '/actions') return page(await actionsOf(env, user, biz, { msg: url.searchParams.get('msg'), bad: url.searchParams.get('bad') === '1' }));
    return go(home);
  }
  if (m !== 'POST') return json({ error: 'not found' }, 404);

  const f = await req.formData().catch(() => new FormData()); let x;
  if ((x = /^\/setup\/([1-5])$/.exec(rest))) return saveStep(env, user, biz, +x[1], f);
  if (rest === '/setup/7') { // Settings, OpenAI: another key, or back to the installer's. The operator in person only
    if (!user.operator || user.machine) return go(home);
    const say = (msg, bad) => go(`${home}/setup?step=7&${bad ? 'bad=1&' : ''}msg=${encodeURIComponent(msg)}`);
    if (f.get('do') === 'back') { await setOpenaiKey(env, ''); return say('Back to the key from the installer.'); }
    const key = String(f.get('key') || '').trim().slice(0, 400);
    if (!/^sk-[\x21-\x7e]{17,}$/.test(key)) return say('That does not look like an OpenAI key. It starts with sk-.', true);
    const r = await openai.call(env, { op: 'check', key, model: env.BRAIN_MODEL, models: [env.LIVE_MODEL, env.BRAIN_MODEL] }); // tried before it is kept: a wrong key would stop every call
    if (r.error) return say(`${r.reason === 'key' ? 'OpenAI does not know that key.' : 'OpenAI did not answer.'} The old one stays.`, true);
    await setOpenaiKey(env, key);
    return say(!r.credit ? 'Saved, but that account has no credit left. Add some at OpenAI.' : r.missing.length ? `Saved, but this key can not use ${r.missing.join(' and ')}.` : 'Saved. The new key works, every call uses it from now on.', !r.credit || r.missing.length > 0);
  }
  if (rest === '/actions/connect') { // the answer of the owner's AI assistant: one or more requests to their system
    const actions = await getActions(env, biz.id), spec = String(f.get('spec') || '').slice(0, 60000);
    const r = parseSpec(spec, { taken: [...TOOLS.map((t) => t.name), ...actions.map((a) => a.name)] });
    if (!r.error && actions.length + r.actions.length > 12) r.error = 'Twelve connected actions is the most. Disconnect one first.';
    if (r.error) return page(await actionsOf(env, user, biz, { msg: r.error, bad: true, draft: spec }), 400);
    for (const a of r.actions) await run(env, 'INSERT INTO actions (id, business_id, name, title, system, description, spec, created_at) VALUES (?,?,?,?,?,?,?,?)', uid().replace(/-/g, '').slice(0, 12), biz.id, a.name, a.title, a.system, a.description, JSON.stringify(a.spec), now());
    return go(`${home}/actions?msg=${encodeURIComponent(`Connected: ${r.actions.map((a) => a.title).join(', ')}. Now paste the key where it asks for one, then send a test.`)}`);
  }
  if ((x = /^\/actions\/([a-f0-9]{12})\/(secret|test|delete)$/.exec(rest))) {
    const a = await one(env, 'SELECT * FROM actions WHERE id = ? AND business_id = ?', x[1], biz.id);
    if (!a) return go(`${home}/actions`);
    if (x[2] === 'delete') { await env.DB.batch([env.DB.prepare("DELETE FROM workflows WHERE business_id = ? AND kind = 'action' AND target = ?").bind(biz.id, a.id), env.DB.prepare('DELETE FROM actions WHERE id = ?').bind(a.id)]); return go(`${home}/actions?msg=Disconnected.`); }
    if (x[2] === 'secret') { const k = String(f.get('secret') || '').trim().slice(0, 4000); if (k) await run(env, 'UPDATE actions SET secret = ? WHERE id = ?', await seal(env, k), a.id); return go(`${home}/actions?msg=${encodeURIComponent('The key is in place, encrypted. Send a test.')}`); }
    // a real request with the example values the assistant gave, so the owner sees exactly what arrives in their system
    const sp = specOf(a), sample = Object.fromEntries(Object.entries(sp.fields).map(([k, d]) => [k, d.example !== '' ? d.example : d.type === 'number' ? 1 : d.type === 'boolean' ? false : `Test ${k}`]));
    const r = await runAction(env, { biz, dry: false }, a, { business: biz.name, time: now(), ...sample }, 'Test. ');
    return go(`${home}/actions?${r.ok ? '' : 'bad=1&'}msg=${encodeURIComponent(r.ok ? `The test went through. Look in ${a.system || 'your system'}: the test record should be there. What was sent is under "Your last tests".` : `The test did not go through: ${r.reason}. What was sent and what came back is under "Your last tests".`)}`);
  }
  if (rest === '/workflows') {
    const event = String(f.get('event') || ''), what = String(f.get('do') || ''), to = cleanEmail(f.get('to')); const say = (t) => go(`${home}/actions?bad=1&msg=${encodeURIComponent(t)}`);
    if (!EVENTS[event]) return say('Choose what it waits for.');
    if ((await one(env, 'SELECT COUNT(*) n FROM workflows WHERE business_id = ?', biz.id)).n >= 20) return say('Twenty workflows is the most. Remove one first.');
    if (what === 'email') {
      if (!to) return say('Write the email address it should go to.');
      // an owner can send their callers' words only to themself; another address is the operator's call
      if (!user.operator && ![user.email, biz.notify_email].includes(to)) return say('Ask whoever runs this AI Rep to add an address that is not yours.');
    } else if (!(await one(env, 'SELECT id FROM actions WHERE id = ? AND business_id = ?', what, biz.id))) return say('That action is not connected.');
    await run(env, 'INSERT INTO workflows (business_id, event, kind, target, only_urgent, created_at) VALUES (?,?,?,?,?,?)', biz.id, event, what === 'email' ? 'email' : 'action', what === 'email' ? to : what, f.get('only_urgent') ? 1 : 0, now());
    return go(`${home}/actions?msg=Added.`);
  }
  if ((x = /^\/workflows\/(\d+)\/delete$/.exec(rest))) { await run(env, 'DELETE FROM workflows WHERE id = ? AND business_id = ?', +x[1], biz.id); return go(`${home}/actions`); }
  if (rest === '/line') {
    if (biz.line_status === 'none') {
      await run(env, "UPDATE businesses SET line_status = 'requested', step = 6 WHERE id = ?", biz.id);
      for (const to of operators(env)) await mailer.call(env, { to, subject: `Phone line requested: ${biz.name}`, label: 'AI Rep', heading: `${biz.name} wants a phone line`, paras: [`Owner: ${biz.owner_email || 'not set'}`, `Office phone: ${biz.phone || 'none given'}`], button: { label: 'Open the business', url: `${env.BASE_URL}${home}/setup?step=6` } });
    }
    return go(`${home}/setup?step=6`);
  }
  if (rest === '/line/code' && user.operator) { // connect an Android phone as the line, or disconnect it. The code shows once, on the page this answers with
    if (f.get('do') === 'off') { await lineOff(env, biz); return go(`${home}/setup?step=6`); }
    if (f.get('do') === 'move') { const ok = await moveLine(env, String(f.get('from') || ''), biz.id); return go(`${home}/setup?step=6${ok ? '' : `&bad=1&msg=${encodeURIComponent('That business has no phone line to move.')}`}`); }
    const lineCode = await newLineCode(env, biz);
    return page(setupPage({ ...(await getBiz(env, biz.id)), voice: biz.voice }, 6, { user, facts: [], lineCode }));
  }
  if (rest === '/line/set' && user.operator) {
    const status = ['none', 'requested', 'live'].includes(f.get('line_status')) ? f.get('line_status') : 'none';
    await run(env, 'UPDATE businesses SET line_number = ?, line_status = ? WHERE id = ?', e164(f.get('line_number')), status, biz.id);
    return go(`${home}/setup?step=6`);
  }
  if (rest === '/facts') {
    const topic = String(f.get('topic') || '').trim().slice(0, 160), text = String(f.get('text') || '').trim().slice(0, 1500);
    if (topic && text && (await one(env, 'SELECT COUNT(*) n FROM facts WHERE business_id = ?', biz.id)).n < 300) await run(env, "INSERT INTO facts (business_id, topic, text, source, created_at) VALUES (?,?,?,'manual',?)", biz.id, topic, text, now());
    return go(`${home}/knowledge`);
  }
  if ((x = /^\/facts\/(\d+)$/.exec(rest))) {
    if (f.get('do') === 'delete') await run(env, 'DELETE FROM facts WHERE id = ? AND business_id = ?', +x[1], biz.id);
    else await run(env, "UPDATE facts SET topic = ?, text = ?, source = 'manual' WHERE id = ? AND business_id = ?", String(f.get('topic') || '').trim().slice(0, 160), String(f.get('text') || '').trim().slice(0, 1500), +x[1], biz.id);
    return go(`${home}/knowledge`);
  }
  if (rest === '/reread') {
    const r = await readWebsite(env, biz, String(f.get('website') || '').trim() || biz.website);
    return go(`${home}/knowledge?msg=${encodeURIComponent(r.error || `Read ${r.pages} pages and wrote ${r.n} facts. The facts you typed are untouched.`)}`);
  }
  if ((x = /^\/messages\/(\d+)\/done$/.exec(rest))) { await run(env, 'UPDATE messages SET done = 1 WHERE id = ? AND business_id = ?', +x[1], biz.id); return go(home); }
  if ((x = /^\/appointments\/([a-f0-9-]{36})\/cancel$/.exec(rest))) { await run(env, "UPDATE appointments SET status = 'canceled' WHERE id = ? AND business_id = ?", x[1], biz.id); return go(home); }
  if (rest === '/delete') {
    await env.DB.batch(['DELETE FROM turns WHERE call_id IN (SELECT id FROM calls WHERE business_id = ?)', 'DELETE FROM calls WHERE business_id = ?', 'DELETE FROM facts WHERE business_id = ?', 'DELETE FROM messages WHERE business_id = ?', 'DELETE FROM appointments WHERE business_id = ?', 'DELETE FROM effects WHERE business_id = ?', 'DELETE FROM actions WHERE business_id = ?', 'DELETE FROM workflows WHERE business_id = ?', 'DELETE FROM logins WHERE business_id = ?', 'DELETE FROM businesses WHERE id = ?'].map((q) => env.DB.prepare(q).bind(biz.id)));
    return go('/app');
  }
  return go(home);
}

export default {
  async fetch(req, env) {
    try { return await handle(req, env); } catch (e) {
      console.error('unhandled', new URL(req.url).pathname, e && e.stack);
      return new Response('Something went wrong on our side.', { status: 500 });
    }
  },
};
