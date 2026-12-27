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

// The moving picture of the Calendar step: Google's own "Access permissions for events", with a pointer that does the three clicks
// on a loop of 12 seconds. Always in Google's light colors, since it shows their screen. With reduced motion it stands still, done.
const GCSS = `.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 6px}.tabs button.on{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.stepn{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:var(--ink);color:var(--paper);font:600 11px 'JetBrains Mono',ui-monospace,monospace;margin-right:6px}
ol.gsteps{margin:12px 0 0;padding-left:20px;font-size:14px;display:grid;gap:8px}ol.gsteps .btn{margin-right:6px}
.gwrap{overflow:hidden;border:1px solid var(--line);border-radius:10px;background:#fff}
.gwin{position:relative;width:566px;height:248px;background:#fff;color:#202124;font:400 14px/1.4 Inter,Arial,sans-serif}
.gbar{height:34px;padding:0 18px;display:flex;gap:8px;align-items:center;font-size:12px;color:#5f6368;border-bottom:1px solid #e8eaed;background:#f8f9fa;white-space:nowrap;overflow:hidden}.gbar b{color:#202124;font-weight:500}
.gtitle{position:absolute;left:18px;top:52px;font-size:16px;color:#202124}
.grow{position:absolute;left:18px;top:92px;display:flex;align-items:center;gap:12px}.glabel{width:214px}
.gbox{width:18px;height:18px;border:2px solid #5f6368;border-radius:3px;display:block;position:relative;animation:gbox 12s infinite}
.gbox i{position:absolute;left:4px;top:0;width:5px;height:10px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg);opacity:0;animation:gtick 12s infinite}
.gsel{position:relative;width:270px;height:36px;border:1px solid #dadce0;border-radius:4px;display:flex;align-items:center;padding:0 30px 0 12px;font-size:13px;color:#3c4043;opacity:.45;animation:gsel 12s infinite}
.gsel em{position:absolute;right:10px;font-style:normal;color:#5f6368}.gsel .gb{position:absolute;left:12px;opacity:0;animation:gb 12s infinite}.gsel .ga{animation:ga 12s infinite}
.gmenu{position:absolute;left:262px;top:130px;width:270px;background:#fff;border-radius:4px;box-shadow:0 2px 10px rgba(0,0,0,.25);font-size:13px;opacity:0;animation:gmenu 12s infinite}.gmenu div{padding:10px 12px}.gmenu .hit{animation:ghit 12s infinite}
.gdlg{position:absolute;left:93px;top:44px;width:380px;background:#fff;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.3);padding:18px 20px 12px;opacity:0;animation:gdlg 12s infinite}
.gdlg b{font-size:16px;font-weight:500}.gdlg p{margin:8px 0 12px;font-size:13px;color:#5f6368}.gdlg div{display:flex;justify-content:flex-end;gap:22px;font-size:13px;font-weight:500;color:#1a73e8}.gdlg .ok{padding:6px 12px;border-radius:4px;animation:gok 12s infinite}
.gcur{position:absolute;left:0;top:0;transform:translate(420px,196px);animation:gcur 12s infinite;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4))}
.gcap{position:absolute;left:0;right:0;bottom:0;height:34px;background:#202124;color:#fff;font-size:13px;font-weight:500}.gcap span{position:absolute;left:18px;top:8px;opacity:0}
.gcap .c1{animation:gc1 12s infinite}.gcap .c2{animation:gc2 12s infinite}.gcap .c3{animation:gc3 12s infinite}
@keyframes gcur{0%,4%{transform:translate(420px,196px)}14%,22%{transform:translate(22px,98px)}34%,44%{transform:translate(432px,158px)}56%,62%{transform:translate(520px,106px)}72%,96%{transform:translate(330px,146px)}100%{transform:translate(420px,196px)}}
@keyframes gbox{0%,17%{background:#fff;border-color:#5f6368}18%,97%{background:#1a73e8;border-color:#1a73e8}100%{background:#fff;border-color:#5f6368}}
@keyframes gtick{0%,17%{opacity:0}18%,97%{opacity:1}100%{opacity:0}}
@keyframes gdlg{0%,19%{opacity:0}21%,41%{opacity:1}43%,100%{opacity:0}}
@keyframes gok{0%,38%{background:transparent}39%,42%{background:#e8f0fe}43%,100%{background:transparent}}
@keyframes gsel{0%,42%{opacity:.45;border-color:#dadce0}44%,97%{opacity:1;border-color:#1a73e8}100%{opacity:.45;border-color:#dadce0}}
@keyframes gmenu{0%,59%{opacity:0}61%,76%{opacity:1}78%,100%{opacity:0}}
@keyframes ghit{0%,71%{background:#fff}72%,100%{background:#e8f0fe}}
@keyframes ga{0%,76%{opacity:1}77%,97%{opacity:0}100%{opacity:1}}@keyframes gb{0%,76%{opacity:0}77%,97%{opacity:1}100%{opacity:0}}
@keyframes gc1{0%,19%{opacity:1}21%,100%{opacity:0}}@keyframes gc2{0%,20%{opacity:0}22%,42%{opacity:1}44%,100%{opacity:0}}@keyframes gc3{0%,43%{opacity:0}45%,97%{opacity:1}100%{opacity:0}}
@media (max-width:640px){.gwin{zoom:.56}}
@media (prefers-reduced-motion:reduce){.gwin *{animation:none!important}.gbox{background:#1a73e8;border-color:#1a73e8}.gbox i,.gsel .gb,.gcap .c3{opacity:1}.gsel{opacity:1}.gsel .ga{opacity:0}.gcur{display:none}}`;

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

  3: (biz, { slots, error, tab, google, closed }) => {
    // a calendar connected by its Google address: the address is inside the feed's own address
    const fromFeed = (/^https:\/\/calendar\.google\.com\/calendar\/ical\/([^/]+)\/public\/basic\.ics$/.exec(biz.calendar_url) || [])[1];
    const gaddr = google ?? (fromFeed ? decodeURIComponent(fromFeed) : ''), other = fromFeed ? '' : biz.calendar_url;
    const on = tab || (other ? (/outlook|office365|live\.com/.test(other) ? 'outlook' : /icloud/.test(other) ? 'icloud' : /calendar\.google/.test(other) ? 'google' : 'other') : 'google');
    const paste = (mode, label, holder) => `<label>${label}</label><input type="url" name="url_${mode}" value="${mode === on || (mode === 'secret' && on === 'google') ? esc(other) : ''}" placeholder="${holder}"><div class="row" style="margin-top:14px"><button name="mode" value="${mode}" formnovalidate>Connect</button></div>`;
    const TABS = [['google', 'Google Calendar'], ['outlook', 'Outlook'], ['icloud', 'Apple iCloud'], ['other', 'Another calendar'], ['none', 'No calendar']];
    return `<h1>Connect your calendar</h1><p class="lead">Your rep reads when you are busy and books callers into the free times. Each booking arrives as a calendar invite in your email.</p>
${biz.booking === 'book' && biz.calendar_url && !closed && !error ? `<div class="note ok">Connected${fromFeed ? ` to ${esc(decodeURIComponent(fromFeed))}` : ''}. ${slots && slots.length ? `Next free times your rep would offer: ${slots.map(esc).join(' · ')}.` : 'No free time in the next two weeks inside your opening hours.'}</div>` : ''}
${biz.booking === 'book' && !biz.calendar_url ? '<div class="note ok">Your rep books into your opening hours, with no outside calendar.</div>' : ''}
${error ? `<div class="note bad">${esc(error)}</div>` : ''}
<style>${GCSS}</style>
<form method="post" action="/b/${biz.id}/setup/3" class="card" data-wait="Reading your calendar.">
<div class="tabs" id="tabs">${TABS.map(([k, l]) => `<button type="button" class="ghost${k === on ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>

<div data-panel="google"${on === 'google' ? '' : ' hidden'}>
${closed ? '<div class="note warm"><b>Google says this calendar is still private</b>, so its busy times cannot be read yet. Do step 2 below, wait a few seconds, then press Connect again.</div>' : ''}
<label><span class="stepn">1</span> The Google address of your calendar <span class="muted">that is all we need from you</span></label><input type="email" name="google" id="gaddr" value="${esc(gaddr)}" placeholder="you@gmail.com" autocomplete="email">
<label><span class="stepn">2</span> Let it show when you are busy <span class="muted">once, on a computer. People see busy or free, never what for</span></label>
<div class="gwrap"><div class="gwin" aria-hidden="true">
<div class="gbar">Settings for my calendars <span>›</span> <b id="gname">${esc(gaddr || 'your calendar')}</b></div>
<div class="gtitle">Access permissions for events</div>
<div class="grow"><span class="gbox"><i></i></span><span class="glabel">Make available to public</span><span class="gsel"><span class="ga">See all event details</span><span class="gb">See only free/busy (hide details)</span><em>▾</em></span></div>
<div class="gmenu"><div class="hit">See only free/busy (hide details)</div><div>See all event details</div></div>
<div class="gdlg"><b>Warning</b><p>Making your calendar public will make all events visible to the world, including via Google search. Are you sure?</p><div><span>Cancel</span><span class="ok">OK</span></div></div>
<svg class="gcur" viewBox="0 0 24 24" width="22" height="22"><path d="M5 3l14 8-6 1.5L10 19z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>
<div class="gcap"><span class="c1">Tick "Make available to public"</span><span class="c2">Press OK on the warning</span><span class="c3">Choose "See only free/busy (hide details)"</span></div></div></div>
<ol class="gsteps"><li><a class="btn ghost" id="gopen" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/u/0/r/settings">Open this calendar's settings in Google</a> <span class="small muted">If it opens all settings, click your calendar's name on the left, under "Settings for my calendars".</span></li>
<li>Under <b>Access permissions for events</b> tick <b>Make available to public</b>, and press <b>OK</b> on the warning.</li>
<li>In the box right next to it choose <b>See only free/busy (hide details)</b>.</li></ol>
<label><span class="stepn">3</span> Connect</label>
<div class="row"><button name="mode" value="google" formnovalidate>${biz.calendar_url && fromFeed ? 'Check it again' : 'Connect my Google calendar'}</button></div>
<details class="how" style="margin-top:18px"${on === 'google' && other ? ' open' : ''}><summary>I do not want my busy times to be public: use the secret address instead</summary>
<ol><li>In Google Calendar on a computer, click the gear at the top right, then <b>Settings</b>.</li><li>On the left, under "Settings for my calendars", click your calendar's name, then <b>Integrate calendar</b>.</li><li>Under <b>Secret address in iCal format</b> press the copy button, and paste it here. Only your rep is given it.</li></ol>
${paste('secret', 'Secret address in iCal format', 'https://calendar.google.com/calendar/ical/.../private-.../basic.ics')}</details></div>

<div data-panel="outlook"${on === 'outlook' ? '' : ' hidden'}>
<ol class="gsteps"><li>In Outlook on the web, click the gear at the top right (<b>Settings</b>), then <b>Calendar</b>, then <b>Shared calendars</b>.</li>
<li>Under <b>Publish a calendar</b> choose your calendar and how much people may see. "Can view when I'm busy" is enough. Press <b>Publish</b>.</li>
<li>Copy the <b>ICS</b> link that appears, and paste it here.</li></ol>
${paste('outlook', 'The ICS link from Outlook', 'https://outlook.office365.com/owa/calendar/.../calendar.ics')}</div>

<div data-panel="icloud"${on === 'icloud' ? '' : ' hidden'}>
<ol class="gsteps"><li>Open <b>icloud.com/calendar</b> on a computer and sign in.</li>
<li>Hold the pointer over your calendar in the list on the left and click the small share button beside its name.</li>
<li>Turn on <b>Public Calendar</b>, press <b>Copy</b>, and paste the link here. Only your rep is given it.</li></ol>
${paste('icloud', 'The link from iCloud', 'webcal://p01-caldav.icloud.com/published/2/...')}</div>

<div data-panel="other"${on === 'other' ? '' : ' hidden'}>
<p class="small muted" style="margin:14px 0 0">Any calendar that can give out an iCal link works: the link usually ends in .ics and is found under sharing, publishing or subscribing.</p>
${paste('other', 'The iCal link of your calendar', 'https://.../calendar.ics')}</div>

<div data-panel="none"${on === 'none' ? '' : ' hidden'}>
<p style="margin:14px 0 0">No calendar to connect? Your rep can still handle appointments.</p>
<div class="row" style="margin-top:12px"><button class="ghost" name="mode" value="hours" formnovalidate>Book into my opening hours</button><button class="ghost" name="mode" value="request" formnovalidate>Do not book: take requests, I confirm</button></div></div>

<label style="margin-top:22px">Length of an appointment</label><select name="slot_min">${[15, 20, 30, 45, 60, 90].map((m) => `<option value="${m}"${m === biz.slot_min ? ' selected' : ''}>${m} minutes</option>`).join('')}</select>
</form>
${biz.booking === 'book' ? `<a class="btn" href="/b/${biz.id}/setup?step=4">Continue</a>` : `<p class="small muted">Right now your rep takes appointment requests and you confirm the time yourself.${biz.step > 3 ? '' : ` <a href="/b/${biz.id}/setup?step=4">Keep it that way and continue</a>`}</p>`}`;
  },

  4: (biz, { user }) => `<h1>Where should your rep report?</h1><p class="lead">Every message and every booking is emailed the moment it happens, with the caller's number.</p>
${biz.notify_pending ? `<div class="note warm">We sent a confirmation link to ${esc(biz.notify_pending)}. Until it is clicked, email goes to ${esc(biz.notify_email || biz.owner_email)}.</div>` : ''}
<form method="post" action="/b/${biz.id}/setup/4" class="card">
<label>Email address</label><input type="email" name="notify_email" value="${esc(biz.notify_pending || biz.notify_email || biz.owner_email)}" required>
${user.operator ? `<p class="small muted" style="margin:8px 0 0">A test email goes there when you continue.</p>
<label>The owner's sign in address <span class="muted">optional. The business's owner can then sign in here with a link by email, and sees only this business</span></label><input type="email" name="owner_email" value="${esc(biz.owner_email)}">`
    : '<p class="small muted" style="margin:8px 0 0">Your sign in address works right away. Another address gets a link to confirm first.</p>'}
<label class="check" style="margin-top:16px"><input type="checkbox" name="notify_every_call"${biz.notify_every_call ? ' checked' : ''}> Also send a summary of every phone call, even when nothing was booked</label>
${next(biz)}</form>`,

  5: (biz, { user }) => `<h1>Meet ${esc(biz.rep_name)}</h1><p class="lead">This is the rep your callers get. Have a real conversation, out loud, the way a caller would. Pick the voice first. Bookings and messages are real unless Practice is ticked: they land on your overview and in your email.</p>
${tryWidget(biz)}
<details class="item"><summary><span class="t">Change the name, the greeting or the rules</span><span class="micro">optional</span></summary><div class="in">
<form method="post" action="/b/${biz.id}/setup/5">
${field("Your rep's name", 'rep_name', biz.rep_name, 'required maxlength="30"')}
<label>Greeting <span class="muted">the first thing a caller hears. Leave empty for the standard one</span></label><input type="text" name="greeting" value="${esc(biz.greeting)}" maxlength="240" placeholder="Thanks for calling ${esc(biz.name)}. This is ${esc(biz.rep_name)}. How can I help?">
<label class="check" style="margin-top:12px"><input type="checkbox" name="announce_ai"${biz.announce_ai ? ' checked' : ''}> Say in the standard greeting that it is an AI assistant</label>
<p class="small muted" style="margin:4px 0 0">Off: it does not bring it up. Either way, a caller who asks whether they are talking to a person is told it is an AI assistant, and it never says it is a person.</p>
<label>Always or never <span class="muted">in your own words</span></label><textarea name="notes" maxlength="2000" placeholder="New patients get a 60 minute visit. Never quote a price for surgery. Calls about billing are a message for Dana.">${esc(biz.notes)}</textarea>
${next(biz, 'Save')}</form></div></details>
<div class="sech">The phone line</div>
<div class="card">${biz.line_status === 'live' ? `<div class="row">${pill('Live', 'good')}<span class="t">${esc(biz.line_number)}</span></div><p class="small muted" style="margin:8px 0 0">Forward the office number to this one, or give it out directly.</p>`
    : user.operator ? `<p style="margin:0">Happy with how ${esc(biz.rep_name)} answers? Give it a phone number. One way is a spare Android phone with a SIM card, plugged into a computer that stays on: <a href="/phone">connect a phone, step by step</a>. The other is a number from a phone carrier that reaches the rep through your OpenAI project: the steps are in the README, under "Connect a phone number". When a number is connected, write it here and set it live.</p>${biz.line_status === 'requested' ? `<div class="row" style="margin-top:10px">${pill('The owner asked for a line', 'warm')}</div>` : ''}`
      : biz.line_status === 'requested' ? `<div class="row">${pill('Requested', 'warm')}<span>Your number is being set up. You get an email when it answers.</span></div>`
        : `<p style="margin:0 0 12px">Happy with how ${esc(biz.rep_name)} answers? Ask for a phone number for it. You forward your office line to that number, all day or only after hours.</p>
<form method="post" action="/b/${biz.id}/line"><button>Request my phone line</button> <a class="small muted" href="/b/${biz.id}" style="margin-left:10px">Not yet, open the dashboard</a></form>`}
${user.operator ? `<form method="post" action="/b/${biz.id}/line/set" class="row" style="margin-top:14px;border-top:1px solid var(--line);padding-top:14px"><input type="tel" name="line_number" value="${esc(biz.line_number)}" placeholder="+15550100142" aria-label="The rep's phone number" style="width:auto;flex:1"><select name="line_status" style="width:auto" aria-label="Status">${[['none', 'Not connected'], ['requested', 'Being set up'], ['live', 'Live']].map(([v, l]) => `<option value="${v}"${v === biz.line_status ? ' selected' : ''}>${l}</option>`).join('')}</select><button class="ghost">Save</button></form>` : ''}</div>
<details class="how" style="margin-top:28px"><summary class="muted small">Delete this business</summary><form method="post" action="/b/${biz.id}/delete" onsubmit="return confirm('Delete this business with its facts, calls, messages and appointments? This cannot be undone.')"><p class="small muted">Removes the business and everything its rep kept: facts, calls, messages, appointments.</p><button class="ghost">Delete everything</button></form></details>`,
};

function client() {
  // one click, then the button waits: reading a website takes a while
  for (const f of document.querySelectorAll('form[data-wait]')) f.addEventListener('submit', (e) => { const b = e.submitter || f.querySelector('button'); if (b && b.value !== 'request' && b.value !== 'hours') { setTimeout(() => { for (const x of f.querySelectorAll('button')) x.disabled = true; }, 0); b.textContent = f.dataset.wait; } });
  // the Calendar step: one panel per kind of calendar
  for (const b of document.querySelectorAll('#tabs [data-tab]')) b.addEventListener('click', () => {
    for (const x of document.querySelectorAll('#tabs [data-tab]')) x.classList.toggle('on', x === b);
    for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== b.dataset.tab;
  });
  // Google's settings page of one calendar has that calendar's address in its own address, so the button can open exactly it
  const g = document.getElementById('gaddr');
  if (g) {
    const aim = () => { const v = g.value.trim().toLowerCase(), ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); document.getElementById('gopen').href = 'https://calendar.google.com/calendar/u/0/r/settings' + (ok ? '/calendar/' + btoa(v).replace(/=+$/, '') : ''); document.getElementById('gname').textContent = ok ? v : 'your calendar'; };
    g.addEventListener('input', aim); aim();
  }
  // the browser's own time zone, the first time through
  const tz = document.getElementById('tz');
  if (tz && tz.dataset.auto === '1') { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (z && ![...tz.options].some((o) => o.value === z)) tz.add(new Option(z, z)); if (z) tz.value = z; } catch (e) { /* keep the default */ } }
}

export function setupPage(biz, step, ctx) {
  const bar = `<div class="steps">${STEPS.map((s, i) => { const n = i + 1; return n === step ? `<span class="on"><i>${n}</i>${s}</span>` : `<a href="/b/${biz.id}/setup?step=${n}"${n < biz.step ? ' class="done"' : ''}><i>${n < biz.step ? '✓' : n}</i>${s}</a>`; }).join('')}</div>`;
  const note = ctx.msg ? `<div class="note ${ctx.bad ? 'bad' : 'ok'}">${esc(ctx.msg)}</div>` : '';
  return shell({ title: `Setup: ${STEPS[step - 1]}`, user: ctx.user, biz: biz.step > 5 ? biz : null, on: 'Setup', narrow: step !== 5, // the last step is the Try it window itself, at its full width
    body: bar + note + STEP[step](biz, ctx), script: `(${client})();${step === 5 ? tryScript : ''}` });
}
