// Onboarding, five steps, one screen each. The same pages are the settings afterwards. Each step is one form that posts to
// /b/<id>/setup/<n>; index.js saves it and comes back here with the next step (or the same one and a message).
import { esc, shell, pill } from '../lib/ui.js';
import { tryWidget, tryScript } from './try.js';

export const STEPS = ['Website', 'Your business', 'Calendar', 'Email', 'Meet your rep'];
const KINDS = ['Medical or dental practice', 'Therapy or wellness', 'Home services', 'Property management', 'Law or accounting office', 'Salon or spa', 'Auto shop', 'Restaurant', 'Other'];
const ZONES = [['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'], ['America/Phoenix', 'Arizona'], ['America/Los_Angeles', 'Pacific'], ['America/Anchorage', 'Alaska'], ['Pacific/Honolulu', 'Hawaii'], ['America/Toronto', 'Toronto'], ['Europe/London', 'London'], ['Europe/Berlin', 'Central Europe'], ['Asia/Jerusalem', 'Israel'], ['Australia/Sydney', 'Sydney']];
const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];

const field = (label, name, value, extra = '') => `<label>${label}</label><input type="text" name="${name}" value="${esc(value)}" ${extra}>`;
const next = (biz, label = 'Continue', back) => `<div class="row" style="margin-top:20px"><button>${label}</button>${back || ''}</div>`;

const STEP = {
  1: (biz, { facts }) => {
    const learned = facts.filter((f) => f.source === 'website');
    return `<h1>Start with your website</h1><p class="lead">Paste the address. Your rep reads it and learns your hours, your services, your prices and the questions people ask.</p>
<form method="post" action="/b/${biz.id}/setup/1" class="card" data-wait="Reading your website. This takes about half a minute.">
${field('Website address', 'website', biz.website, 'placeholder="yourbusiness.com" autofocus')}
<div class="row" style="margin-top:16px"><button>${learned.length ? 'Read it again' : 'Read my website'}</button><a class="small muted" href="/b/${biz.id}/setup?step=2">${learned.length ? 'Continue' : 'No website? Skip, you can type the facts in'}</a></div></form>
${learned.length ? `<div class="sech">What your rep learned · ${learned.length} facts</div><div class="card">${learned.slice(0, 8).map((f) => `<div class="fact"><div><div class="t">${esc(f.topic)}</div><p>${esc(f.text)}</p></div></div>`).join('')}
${learned.length > 8 ? `<div class="fact"><a class="small" href="/b/${biz.id}/knowledge">See all ${learned.length}, fix or add</a></div>` : ''}</div>
<a class="btn" href="/b/${biz.id}/setup?step=2">Looks right, continue</a> <a class="btn ghost" href="/b/${biz.id}/knowledge">Fix or add facts</a>` : ''}`;
  },

  2: (biz, { user }) => `<h1>Your business</h1><p class="lead">${biz.site_read_at ? 'We filled in what your website says. Check it.' : 'The basics your rep says on every call.'}</p>
<form method="post" action="/b/${biz.id}/setup/2" class="card">
${field('Business name', 'name', biz.name, 'required')}
<label>Kind of business</label><select name="kind">${[...new Set([...(biz.kind && !KINDS.includes(biz.kind) ? [biz.kind] : []), ...KINDS])].map((k) => `<option${k === biz.kind ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>
<label>Office phone <span class="muted">where a caller is transferred when a person is needed</span></label><input type="tel" name="phone" value="${esc(biz.phone)}" placeholder="+1 555 010 0142">
${field('Address <span class="muted">optional</span>', 'address', biz.address)}
<label>Time zone</label><select name="tz" id="tz" data-auto="${biz.step <= 2 && !user.operator ? 1 : 0}">${[...(ZONES.some(([z]) => z === biz.tz) ? [] : [[biz.tz, biz.tz]]), ...ZONES].map(([z, l]) => `<option value="${z}"${z === biz.tz ? ' selected' : ''}>${esc(l)} (${z})</option>`).join('')}</select>
<label>Opening hours</label><div class="hours">${DAYS.map(([k, n]) => { const h = biz.hours[k]; return `<label class="check"><input type="checkbox" name="open_${k}"${h ? ' checked' : ''}> ${n}</label><input type="time" name="from_${k}" value="${h ? h[0] : '09:00'}" aria-label="${n} opens"><span><input type="time" name="to_${k}" value="${h ? h[1] : '17:00'}" aria-label="${n} closes"></span>`; }).join('')}</div>
${next(biz)}</form>`,

  3: (biz, { slots, error }) => `<h1>Connect your calendar</h1><p class="lead">Your rep reads when you are busy and books callers into the free times. Each booking arrives as a calendar invite in your email.</p>
${biz.booking === 'book' && biz.calendar_url ? `<div class="note ok">Connected. ${slots && slots.length ? `Next free times your rep would offer: ${slots.map(esc).join(' · ')}.` : 'No free time in the next two weeks inside your opening hours.'}</div>` : ''}
${biz.booking === 'book' && !biz.calendar_url ? '<div class="note ok">Your rep books into your opening hours, with no outside calendar.</div>' : ''}
${error ? `<div class="note bad">${esc(error)}</div>` : ''}
<form method="post" action="/b/${biz.id}/setup/3" class="card" data-wait="Reading your calendar.">
<label>Private calendar address <span class="muted">the iCal link, it ends in .ics</span></label><input type="url" name="calendar_url" value="${esc(biz.calendar_url)}" placeholder="https://calendar.google.com/calendar/ical/.../basic.ics">
<details class="how"><summary>Google Calendar: where is it?</summary><ol><li>Open Google Calendar on a computer, click the gear, then Settings.</li><li>On the left, click your calendar's name.</li><li>Scroll to "Secret address in iCal format" and copy it.</li></ol></details>
<details class="how"><summary>Outlook</summary><ol><li>Settings, Calendar, Shared calendars.</li><li>Under "Publish a calendar" pick your calendar and "Can view all details", then Publish.</li><li>Copy the ICS link.</li></ol></details>
<details class="how"><summary>Apple iCloud</summary><ol><li>In Calendar, click the share icon next to the calendar and tick Public Calendar.</li><li>Copy the link. We read it, nobody else is given it.</li></ol></details>
<label>Length of an appointment</label><select name="slot_min">${[15, 20, 30, 45, 60, 90].map((m) => `<option value="${m}"${m === biz.slot_min ? ' selected' : ''}>${m} minutes</option>`).join('')}</select>
<div class="row" style="margin-top:20px"><button name="mode" value="calendar">${biz.calendar_url ? 'Save and check' : 'Connect calendar'}</button>
<button class="ghost" name="mode" value="hours" formnovalidate>No calendar: book into my opening hours</button>
<button class="ghost" name="mode" value="request" formnovalidate>Don't book: take requests, I confirm</button></div></form>
${biz.booking === 'book' ? `<a class="btn" href="/b/${biz.id}/setup?step=4">Continue</a>` : `<p class="small muted">Right now your rep takes appointment requests and you confirm the time yourself.${biz.step > 3 ? '' : ` <a href="/b/${biz.id}/setup?step=4">Keep it that way and continue</a>`}</p>`}`,

  4: (biz, { user }) => `<h1>Where should your rep report?</h1><p class="lead">Every message and every booking is emailed the moment it happens, with the caller's number.</p>
${biz.notify_pending ? `<div class="note warm">We sent a confirmation link to ${esc(biz.notify_pending)}. Until it is clicked, email goes to ${esc(biz.notify_email || biz.owner_email)}.</div>` : ''}
<form method="post" action="/b/${biz.id}/setup/4" class="card">
<label>Email address</label><input type="email" name="notify_email" value="${esc(biz.notify_pending || biz.notify_email || biz.owner_email)}" required>
${user.operator ? `<p class="small muted" style="margin:8px 0 0">A test email goes there when you continue.</p>
<label>The owner's sign in address <span class="muted">optional. The business's owner can then sign in here with a link by email, and sees only this business</span></label><input type="email" name="owner_email" value="${esc(biz.owner_email)}">`
    : '<p class="small muted" style="margin:8px 0 0">Your sign in address works right away. Another address gets a link to confirm first.</p>'}
<label class="check" style="margin-top:16px"><input type="checkbox" name="notify_every_call"${biz.notify_every_call ? ' checked' : ''}> Also send a summary of every phone call, even when nothing was booked</label>
${next(biz)}</form>`,

  5: (biz, { user }) => `<h1>Meet ${esc(biz.rep_name)}</h1><p class="lead">This is the rep your callers get. Type or talk to it the way a caller would. What it books and the messages it takes arrive in your email for real, so you see what you would get.</p>
${tryWidget(biz)}
<details class="item"><summary><span class="t">Change the name, the greeting or the rules</span><span class="micro">optional</span></summary><div class="in">
<form method="post" action="/b/${biz.id}/setup/5">
${field("Your rep's name", 'rep_name', biz.rep_name, 'required maxlength="30"')}
<label>Greeting <span class="muted">the first thing a caller hears. Leave empty for the standard one</span></label><input type="text" name="greeting" value="${esc(biz.greeting)}" maxlength="240" placeholder="Thanks for calling ${esc(biz.name)}. This is ${esc(biz.rep_name)}, the AI assistant. How can I help?">
<label>Always or never <span class="muted">in your own words</span></label><textarea name="notes" maxlength="2000" placeholder="New patients get a 60 minute visit. Never quote a price for surgery. Calls about billing are a message for Dana.">${esc(biz.notes)}</textarea>
${next(biz, 'Save')}</form></div></details>
<div class="sech">The phone line</div>
<div class="card">${biz.line_status === 'live' ? `<div class="row">${pill('Live', 'good')}<span class="t">${esc(biz.line_number)}</span></div><p class="small muted" style="margin:8px 0 0">Forward the office number to this one, or give it out directly.</p>`
    : user.operator ? `<p style="margin:0">Happy with how ${esc(biz.rep_name)} answers? Give it a phone number. The number comes from a phone carrier and reaches the rep through your OpenAI project: the steps are in the README, under "Connect a phone number". When it is connected, write the number here and set it live.</p>${biz.line_status === 'requested' ? `<div class="row" style="margin-top:10px">${pill('The owner asked for a line', 'warm')}</div>` : ''}`
      : biz.line_status === 'requested' ? `<div class="row">${pill('Requested', 'warm')}<span>Your number is being set up. You get an email when it answers.</span></div>`
        : `<p style="margin:0 0 12px">Happy with how ${esc(biz.rep_name)} answers? Ask for a phone number for it. You forward your office line to that number, all day or only after hours.</p>
<form method="post" action="/b/${biz.id}/line"><button>Request my phone line</button> <a class="small muted" href="/b/${biz.id}" style="margin-left:10px">Not yet, open the dashboard</a></form>`}
${user.operator ? `<form method="post" action="/b/${biz.id}/line/set" class="row" style="margin-top:14px;border-top:1px solid var(--line);padding-top:14px"><input type="tel" name="line_number" value="${esc(biz.line_number)}" placeholder="+15550100142" aria-label="The rep's phone number" style="width:auto;flex:1"><select name="line_status" style="width:auto" aria-label="Status">${[['none', 'Not connected'], ['requested', 'Being set up'], ['live', 'Live']].map(([v, l]) => `<option value="${v}"${v === biz.line_status ? ' selected' : ''}>${l}</option>`).join('')}</select><button class="ghost">Save</button></form>` : ''}</div>
<details class="how" style="margin-top:28px"><summary class="muted small">Delete this business</summary><form method="post" action="/b/${biz.id}/delete" onsubmit="return confirm('Delete this business with its facts, calls, messages and appointments? This cannot be undone.')"><p class="small muted">Removes the business and everything its rep kept: facts, calls, messages, appointments.</p><button class="ghost">Delete everything</button></form></details>`,
};

function client() {
  // one click, then the button waits: reading a website takes a while
  for (const f of document.querySelectorAll('form[data-wait]')) f.addEventListener('submit', (e) => { const b = e.submitter || f.querySelector('button'); if (b && b.value !== 'request' && b.value !== 'hours') { setTimeout(() => { for (const x of f.querySelectorAll('button')) x.disabled = true; }, 0); b.textContent = f.dataset.wait; } });
  // the browser's own time zone, the first time through
  const tz = document.getElementById('tz');
  if (tz && tz.dataset.auto === '1') { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (z && ![...tz.options].some((o) => o.value === z)) tz.add(new Option(z, z)); if (z) tz.value = z; } catch (e) { /* keep the default */ } }
}

export function setupPage(biz, step, ctx) {
  const bar = `<div class="steps">${STEPS.map((s, i) => { const n = i + 1; return n === step ? `<span class="on"><i>${n}</i>${s}</span>` : `<a href="/b/${biz.id}/setup?step=${n}"${n < biz.step ? ' class="done"' : ''}><i>${n < biz.step ? '✓' : n}</i>${s}</a>`; }).join('')}</div>`;
  const note = ctx.msg ? `<div class="note ${ctx.bad ? 'bad' : 'ok'}">${esc(ctx.msg)}</div>` : '';
  return shell({ title: `Setup: ${STEPS[step - 1]}`, user: ctx.user, biz: biz.step > 5 ? biz : null, on: 'Setup', narrow: true, body: bar + note + STEP[step](biz, ctx), script: `(${client})();${step === 5 ? tryScript : ''}` });
}
