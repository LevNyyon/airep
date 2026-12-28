// The owner's pages after setup: the calls (what needs them, appointments, every call with its words), the knowledge page
// (the facts the rep answers from and the website they are read from), the rep's own page (talk to it, its name, greeting and rules), and the list of businesses for somebody who has several (operators see all).
import { esc, shell, pill } from '../lib/ui.js';
import { tryWidget, tryScript } from './try.js';
import { lineState, repFields } from './setup.js';

const short = (iso, tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
const KIND = { message: 'Message', appointment_request: 'Appointment request', appointment_change: 'Appointment change' };
const OUT = { booked: ['Booked', 'good'], message: ['Message', 'warm'], request: ['Request', 'warm'], transfer: ['Transferred', ''] };
const post = (action, label, cls = 'ghost') => `<form method="post" action="${action}" style="margin:0"><button class="${cls}">${label}</button></form>`;

function words(turns) {
  return turns.map((t) => {
    if (t.role !== 'tool') return `<div class="msg ${t.role === 'caller' ? 'caller' : 'rep'}">${esc(t.text)}</div>`;
    let d = {}; try { d = JSON.parse(t.data || '{}'); } catch { /* raw */ }
    const r = d.result || {}; const ok = r.available || r.booked || r.saved || r.transfer || r.sent;
    return `<div class="did${ok ? '' : ' no'}">${ok ? '✓' : '·'} ${esc(t.text.replace(/_/g, ' '))}${r.when ? ` · ${esc(r.when)}` : ''}${!ok && r.reason ? ` · ${esc(String(r.reason).replace(/_/g, ' '))}` : ''}</div>`;
  }).join('');
}

export function overviewPage({ user, biz, calls, turns, messages, appts, nFacts }) {
  const by = Map.groupBy(turns, (t) => t.call_id);
  const body = `<div class="row spread"><div><h1>${esc(biz.name || 'Your business')}</h1><div class="row" style="margin-top:8px">${pill(`${nFacts} facts`, nFacts ? 'good' : 'warm')}<a href="/b/${biz.id}/setup?step=3" style="text-decoration:none">${pill(biz.booking === 'book' ? (biz.calendar_url ? 'Calendar connected' : 'Books into opening hours') : 'No calendar yet: connect one', biz.booking === 'book' ? 'good' : 'warm')}</a>${pill(`Reports to ${biz.notify_email || biz.owner_email}`, 'good')}</div></div>
<a class="btn" href="/b/${biz.id}/try">Talk to ${esc(biz.rep_name)}</a></div>
${biz.step <= 5 ? `<div class="note warm">Setup is not finished. <a href="/b/${biz.id}/setup?step=${biz.step}">Continue where you stopped</a></div>` : ''}
<div class="stats"><div class="stat"><span class="micro">Calls, 30 days</span><b>${calls.length}</b></div><div class="stat"><span class="micro">Waiting for you</span><b>${messages.length}</b></div><div class="stat"><span class="micro">Coming appointments</span><b>${appts.length}</b></div></div>
<div class="sech">Waiting for you</div>
${messages.length ? messages.map((m) => `<div class="card"><div class="row spread"><div class="row">${pill(m.urgent ? 'Urgent' : KIND[m.kind] || 'Message', m.urgent ? 'hot' : 'warm')}<span class="t">${esc(m.name || 'A caller')}</span>${m.phone && m.phone !== 'declined' ? `<a href="tel:${esc(m.phone)}">${esc(m.phone)}</a>` : ''}<span class="small muted">${esc(short(m.created_at, biz.tz))}</span></div>${post(`/b/${biz.id}/messages/${m.id}/done`, 'Done')}</div><p style="margin:10px 0 0;white-space:pre-wrap">${esc(m.text)}</p></div>`).join('') : '<div class="none">Nothing. Messages and requests your rep takes show up here and in your email.</div>'}
<div class="sech">Coming appointments</div>
${appts.length ? appts.map((a) => `<div class="card"><div class="row spread"><div class="row"><span class="t">${esc(short(a.start_at, biz.tz))}</span><span>${esc(a.name)}</span><a href="tel:${esc(a.phone)}">${esc(a.phone)}</a>${a.reason ? `<span class="small muted">${esc(a.reason)}</span>` : ''}</div>${post(`/b/${biz.id}/appointments/${a.id}/cancel`, 'Cancel')}</div></div>`).join('') : '<div class="none">None booked yet.</div>'}
<div class="sech">Calls</div>
${calls.length ? calls.map((c) => { const o = OUT[c.outcome]; return `<details class="item"><summary><span class="row"><span class="t">${esc(short(c.started_at, biz.tz))}</span>${pill({ text: 'Typed', web: 'Browser', phone: 'Phone', line: 'Phone' }[c.channel] || c.channel)}${c.caller ? `<span class="small">${esc(c.caller)}</span>` : ''}${c.dry ? pill('Practice') : ''}</span>${o ? pill(o[0], o[1]) : '<span class="small muted">Answered</span>'}</summary><div class="in"><div class="chat" style="max-height:none;min-height:0">${words(by.get(c.id) || []) || '<span class="none">No words were kept for this call.</span>'}</div></div></details>`; }).join('') : `<div class="none">No calls yet. <a href="/b/${biz.id}/try">Make the first one yourself</a>.</div>`}`;
  return shell({ title: 'Calls', user, biz, on: 'Calls', body });
}

export function knowledgePage({ user, biz, facts, msg }) {
  const body = `<h1>What ${esc(biz.rep_name)} knows</h1><p class="lead">Your rep answers only from these facts, your hours and your address. Something a caller asked that is missing here gets "I don't have that, can I take a message?".</p>
${msg ? `<div class="note ok">${esc(msg)}</div>` : ''}
<form method="post" action="/b/${biz.id}/facts" class="card"><div class="t">Add a fact</div>
<label>Topic, or the question a caller asks</label><input type="text" name="topic" required maxlength="160" placeholder="Do you take walk ins?">
<label>The answer</label><textarea name="text" required maxlength="1500" placeholder="Yes, weekdays before 11. Walk ins wait for the first free slot."></textarea>
<div style="margin-top:14px"><button>Add</button></div></form>
<form method="post" action="/b/${biz.id}/reread" class="card" onsubmit="var b=this.querySelector('button');b.textContent='Reading. About half a minute.';setTimeout(function(){b.disabled=true},0)"><div class="t">Your website</div>
<label for="kweb">Its address <span class="muted">your rep reads it and writes the facts from it. The facts you typed are untouched</span></label>
<div class="say" style="margin:0"><input type="text" id="kweb" name="website" value="${esc(String(biz.website || '').replace(/^https?:\/\//, '').replace(/\/$/, ''))}" required placeholder="yourbusiness.com"><button class="ghost">${biz.website ? 'Read it again' : 'Read my website'}</button></div></form>
<div class="sech">${facts.length} facts</div>
${facts.length ? facts.map((f) => `<details class="item"><summary><span><span class="t">${esc(f.topic)}</span><span class="small muted" style="display:block">${esc(f.text.slice(0, 140))}${f.text.length > 140 ? '…' : ''}</span></span>${pill(f.source === 'website' ? 'Website' : 'Typed')}</summary><div class="in">
<form method="post" action="/b/${biz.id}/facts/${f.id}"><input type="text" name="topic" value="${esc(f.topic)}" required maxlength="160"><textarea name="text" required maxlength="1500" style="margin-top:8px">${esc(f.text)}</textarea>
<div class="row" style="margin-top:10px"><button class="ghost" name="do" value="save">Save</button><button class="ghost" name="do" value="delete" formnovalidate>Delete</button></div></form></div></details>`).join('') : '<div class="none">No facts yet. Add one, or read your website, above.</div>'}`;
  return shell({ title: 'Knowledge', user, biz, on: 'Knowledge', body });
}

// The rep's own page: the talk window on top, then who it is. Change something, save, and hear it in the same place.
export function tryPage({ user, biz, msg }) {
  const body = `<h1>Talk to ${esc(biz.rep_name)}</h1><p class="lead">Have a real conversation, out loud, the way a caller would. Pick the voice first. Bookings and messages are real unless Practice is ticked: they land on Calls and in your email.</p>
${msg ? `<div class="note ok">${esc(msg)}</div>` : ''}${tryWidget(biz)}
<p class="small muted">Typing and talking run the same rep with the same rules. If an answer is wrong, the fix is almost always a fact: <a href="/b/${biz.id}/knowledge">open Knowledge</a>.</p>
<div class="sech">Name, greeting and rules</div>
<form method="post" action="/b/${biz.id}/setup/5" class="card"><input type="hidden" name="back" value="rep">${repFields(biz).join('')}<div style="margin-top:14px"><button>Save</button></div></form>`;
  return shell({ title: biz.rep_name, user, biz, on: 'Rep', body, script: tryScript });
}

export function listPage({ user, list }) {
  const body = `<div class="row spread"><h1>Businesses</h1>${user.operator ? post('/app/new', 'Add a business', '') : ''}</div>
${list.map((b) => `<a class="card" style="display:block;text-decoration:none" href="/b/${b.id}${b.step <= 5 ? `/setup?step=${b.step}` : ''}"><div class="row spread"><span><span class="t">${esc(b.name || 'New business')}</span> <span class="small muted">${esc(b.owner_email || '')}</span></span><span class="row">${b.step <= 5 ? pill(`Setup ${b.step} of 6`, 'warm') : ''}${lineState(b).code ? pill(lineState(b).connected ? 'Phone connected' : 'Phone not answering', lineState(b).connected ? 'good' : 'warm') : ''}${b.line_status === 'live' ? pill(b.line_number, 'good') : b.line_status === 'requested' ? pill('Line requested', 'warm') : ''}</span></div></a>`).join('')}`;
  return shell({ title: 'Businesses', user, body });
}

// a small page with one message: check your email, link expired, address confirmed
export const notePage = ({ title, text, link, user = null }) => shell({ title, user, narrow: true, body: `<h1>${esc(title)}</h1><p class="lead">${esc(text)}</p>${link ? `<a class="btn" href="${esc(link.url)}">${esc(link.label)}</a>` : ''}` });

// /start: the install key. The installer opens /start#key=<key>: the page takes the key from behind the #, posts it and wipes the address.
export const startPage = (error) => shell({ title: 'Open your AI Rep', user: null, narrow: true, body: `<h1>Open your AI Rep</h1><p class="lead">This door is for whoever installed it. The key is in the file <code>.key</code> of the install folder; <code>npm run setup -- --login</code> opens this page with it.</p>
${error ? `<div class="note bad">${esc(error)}</div>` : ''}<form method="post" action="/start" class="card" id="keyform"><label>Install key</label><input type="password" name="key" id="key" required autocomplete="off" style="width:100%;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink)"><div style="margin-top:14px"><button>Open</button></div></form>
<p class="small muted">The owner of a business signs in <a href="/signin">with a link by email</a>.</p>`,
  script: "var k=new URLSearchParams(location.hash.slice(1)).get('key');if(k){history.replaceState(null,'',location.pathname);document.getElementById('key').value=k;document.getElementById('keyform').submit()}" });

// /signin: a business owner asks for a link by email
export const signinPage = (msg) => shell({ title: 'Sign in', user: null, narrow: true, body: `<h1>Sign in</h1><p class="lead">We email you a link. No password.</p>
${msg ? '<div class="note bad">That is not an email address.</div>' : ''}<form method="post" action="/login" class="card"><label>Your email</label><input type="email" name="email" required autocomplete="email" autofocus><div style="margin-top:14px"><button>Email me the link</button></div></form>
<p class="small muted">You installed this AI Rep? <a href="/start">Open it with your install key</a>.</p>` });
