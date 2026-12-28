// Onboarding, six steps, one screen each, built like the phone guide (phone/guide.html; Envoy's Setup uses the same pieces under the
// same names): dots on top, one card on the left (where you are, the title, why, the numbered things to do, the checks the page ticks
// by itself, "You should now see", ONE main button) and on the right a machine that acts this very step out: a computer, and for the
// phone line the computer and then the phone (src/lib/stage.js plays src/pages/setup-scenes.js). Nothing folds: a setting is part of a
// step, another way to do something is a screen of its own behind one plain link (WAY below), help is one short line or it is not there.
// Afterwards four of them are the settings (Business, Calendar, Email, Phone line). A step's form posts to /b/<id>/setup/<n>; index.js saves it and comes back here: the
// same step with its check turned true, or a message.
import { esc, shell, pill, lineState } from '../lib/ui.js';
import { tryWidget, tryScript } from './try.js';
import { qrSvg } from '../lib/qr.js';
import { STAGE_CSS, stage, stageScript } from '../lib/stage.js';
import { scenes } from './setup-scenes.js';

export { lineState };
const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

export const STEPS = ['Website', 'Your business', 'Calendar', 'Email', 'Meet your rep', 'Phone line'];
// once setup is done these pages are the settings. The website lives on Knowledge and the rep on its own page (the rep's name in the menu)
const SETTINGS = [[2, 'Business'], [3, 'Calendar'], [4, 'Email'], [6, 'Phone line']], OPENAI = [7, 'OpenAI']; // OpenAI: the operator only, and for the whole install
const KINDS = ['Medical or dental practice', 'Therapy or wellness', 'Home services', 'Property management', 'Law or accounting office', 'Salon or spa', 'Auto shop', 'Restaurant', 'Other'];
const ZONES = [['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'], ['America/Phoenix', 'Arizona'], ['America/Los_Angeles', 'Pacific'], ['America/Anchorage', 'Alaska'], ['Pacific/Honolulu', 'Hawaii'], ['America/Toronto', 'Toronto'], ['Europe/London', 'London'], ['Europe/Berlin', 'Central Europe'], ['Asia/Jerusalem', 'Israel'], ['Australia/Sydney', 'Sydney']];
const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];

// The look of a step. The class names are Envoy's too (.g, .gdots, .acts, .ticks, .see): keep the two alike.
const GUIDE = `.g{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:32px;align-items:start}.g>.card,.g1>.card{border-radius:12px;padding:26px 28px 22px;margin:0}.g1{max-width:560px}.g h1,.g1 h1{font-size:26px;margin:8px 0}.g .lead,.g1 .lead{margin:0 0 18px}
.g>aside{position:sticky;top:76px}.g .mach{position:static}
.gdots{display:flex;gap:6px;margin:0 0 18px;padding:0;list-style:none}.gdots li{width:30px;height:30px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--mute);font:500 12px 'JetBrains Mono',ui-monospace,monospace;display:grid;place-items:center}
.gdots a{color:inherit;text-decoration:none;width:100%;height:100%;display:grid;place-items:center}.gdots .done{background:var(--greenbg);border-color:transparent;color:var(--greentext)}.gdots .now{background:var(--ink);border-color:var(--ink);color:var(--paper)}
.acts{margin:0 0 18px;padding:0;list-style:none;counter-reset:a;display:grid;gap:14px}.acts>li{counter-increment:a;display:grid;grid-template-columns:26px minmax(0,1fr);gap:10px;align-items:start}
.acts>li::before{content:counter(a);font:500 12px 'JetBrains Mono',ui-monospace,monospace;width:26px;height:26px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;color:var(--mute)}
.acts.done>li::before{content:'\\2713';background:var(--greenbg);border-color:transparent;color:var(--greentext)}.acts label{margin:12px 0 6px}.acts label:first-child{margin-top:3px}.acts p{margin:6px 0 0}.acts>li>div{padding-top:2px}
.ticks{margin:0 0 14px;padding:0;list-style:none;display:grid;gap:6px;font-size:14px}.ticks li{display:grid;grid-template-columns:20px 1fr;gap:8px;align-items:center;color:var(--mute)}
.ticks li::before{content:'';width:16px;height:16px;border-radius:50%;border:1.5px solid var(--line);font-size:11px;line-height:1;display:grid;place-items:center}.ticks li.yes{color:var(--ink)}.ticks li.yes::before{content:'\\2713';border-color:var(--green);background:var(--green);color:#fff}
.see{border-left:3px solid var(--line);background:var(--paper);border-radius:0 10px 10px 0;padding:12px 16px;margin:0 0 20px}.see.on{border-left-color:var(--green);background:var(--greenbg)}.see.on .micro{color:var(--greentext)}.see.warm{border-left-color:var(--amber);background:var(--amberbg)}.see div{margin-top:4px}
.go{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.go form{margin:0}.go>button:not(.ghost):not(.link),.go>.btn:not(.ghost),.go>form>button:not(.ghost){font-size:15px;padding:11px 18px}
.more{display:flex;flex-wrap:wrap;gap:6px 20px;margin:16px 0 0;font-size:13px;color:var(--mute)}.more a{color:var(--mute)}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}.tabs button.on{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.g .trywrap{display:block;margin:0 0 18px}.g .trywrap>.card{border:0;padding:0;margin:0;background:none}.g .trywrap>.trail{position:static;max-height:none;border-top:1px solid var(--line);border-radius:0;padding:14px 0 0;margin:14px 0 0}.g .chat{min-height:110px;max-height:300px}
@media (max-width:860px){.g{grid-template-columns:minmax(0,1fr)}.g>aside{position:static}.g>.card{padding:20px 18px}}`;

// The parts of a step.
const acts = (list, done = false) => `<ol class="acts${done ? ' done' : ''}">${list.map((a) => `<li><div>${a}</div></li>`).join('')}</ol>`;
// a check the page ticks by itself from what is typed: [field, rule, label, needed to go on]
const ticks = (list) => `<ul class="ticks">${list.map(([name, rule, label, need]) => `<li data-tick="${name}" data-rule="${rule}"${need ? ' data-need="1"' : ''}><span>${label}${need ? '' : ' <span class="muted small">optional</span>'}</span></li>`).join('')}</ul>`;
// what proves the step worked. Plain while it is still to come, green once it is true: on (the server checked it), live (it turns
// true on the screen once the needed checks are ticked), 'warm' for something to look at
const see = (html, on = false, { live = false, label = '', attr = '' } = {}) => `<div class="see${on === 'warm' ? ' warm' : on ? ' on' : ''}"${live ? ' data-live="1"' : ''}${attr}><p class="micro">${label || (on ? '✓ Checked' : 'You should now see')}</p><div>${html}</div></div>`;
// the plain links under a step's button: another way to do it, each a screen of its own
const more = (...links) => `<p class="more">${links.filter(Boolean).join('')}</p>`;

// "Connect a phone" is a screen of its own with nothing else on it: the square, one line, the wait (no distractions while connecting).
// The code shows this once, on this screen; the other ways to use it are a second view behind one plain link.
function connectPhone(biz, lineCode) {
  const id = esc(biz.id), back = `/b/${id}/setup?step=6`;
  const copy = (pid, text) => `<pre id="${pid}" style="margin:0 0 8px;padding:10px;border:1px solid var(--line);border-radius:10px;font:12px/1.5 'JetBrains Mono',ui-monospace,monospace;white-space:pre-wrap;word-break:break-all">${text}</pre>
<button type="button" class="ghost" onclick="navigator.clipboard.writeText(document.getElementById('${pid}').textContent);this.textContent='Copied'">Copy</button>`;
  const flip = (other) => `document.getElementById('linewait').hidden=${other};document.getElementById('lineother').hidden=${!other};return false`;
  return `<div style="text-align:center"><h1>Connect a phone</h1>
<div id="linewait"><p class="lead" style="margin:0 auto 24px">In the Phone Line app tap <b>Connect AI Rep</b> and point the phone at this square.</p>
${qrSvg(`${lineCode.split('/api/b/')[0]}/phone/link#${encodeURIComponent(lineCode)}`, { size: 280 })}
<div class="row" style="justify-content:center;margin-top:18px">${pill('Waiting for the phone', 'warm')}</div>
<p style="margin:28px 0 0"><a class="small muted" href="#" onclick="${flip(true)}">Other ways to connect</a></p></div>
<div id="linedone" hidden><div class="row" style="justify-content:center;margin:8px 0 24px">${pill('Connected', 'good')}<span class="t" id="linedev"></span></div><a class="btn" href="${back}">Done</a></div></div>
<div id="lineother" hidden style="margin-top:8px"><p style="margin:0 0 4px"><b>The phone's own camera</b></p><p class="small muted" style="margin:0 0 18px">It reads the square too: the page it opens has one button, Connect this phone.</p>
<p style="margin:0 0 4px"><b>Type the code into the app</b></p><p class="small muted" style="margin:0 0 6px">It is shown this once.</p>
${copy('linecmd', esc(lineCode))}
<p style="margin:20px 0 4px"><b>No app on the phone: a cable</b></p><p class="small muted" style="margin:0 0 6px">Plug the phone into the computer that holds the AI Rep folder (<a href="/phone" target="_blank">the guide</a> shows how to get the phone ready) and run this in that folder. It starts the line in practice, and the computer has to stay on.</p>
${copy('linerun', `cd phone &amp;&amp; npm install &amp;&amp; npm run connect &amp;&amp; node bridge.mjs --code '${esc(lineCode)}'`)}
<p style="margin:24px 0 0"><a class="small muted" href="#" onclick="${flip(false)}">Back to the square</a></p></div>
<p id="lineback" style="text-align:center;margin-top:20px"><a class="small muted" href="${back}">Not now, back to Setup</a></p>
<script>const t=setInterval(async()=>{try{const r=await(await fetch('/api/b/${id}/line')).json();if(!r.connected)return;clearInterval(t);document.getElementById('linedev').textContent=r.device||'Android phone';for(const i of['linewait','lineother','lineback','linedone'])document.getElementById(i).hidden=i!=='linedone'}catch{}},3000)</script>`;
}

// Each step gives { title, why, left, right } (and note; msgInSee when its own check already says what the message says; talk when
// the Try it window is in it). right is the machine: stage('<scene>', host). Without right the card stands alone.
const STEP = {
  1: (biz, { facts, msg, bad, host }) => {
    const learned = facts.filter((f) => f.source === 'website'), done = learned.length > 0, id = biz.id;
    const topics = learned.slice(0, 3).map((f) => esc(f.topic)).join(', ');
    return { title: 'Start with your website', why: 'Your rep reads it and learns your hours, your services, your prices and the questions people ask.', msgInSee: done,
      left: `<form method="post" action="/b/${id}/setup/1" data-guide data-wait="Reading your website. About half a minute.">
${acts([`<label for="website">Type the address of your website</label><input type="text" id="website" name="website" value="${esc(biz.website)}" placeholder="yourbusiness.com"${done ? '' : ' autofocus'}>`,
        'Press <b>Read my website</b>. It takes about half a minute, and the button says so while it reads.'], done)}
${done ? '' : ticks([['website', 'site', 'An address to read', 1]])}
${see(done ? `${msg && !bad ? `${esc(msg)} ` : ''}Your rep learned <b>${learned.length} facts</b> from ${esc(String(biz.website).replace(/^https?:\/\//, ''))}: ${topics}${learned.length > 3 ? ` and ${learned.length - 3} more` : ''}. <a href="/b/${id}/knowledge">See them all, fix or add</a>.` : 'The number of facts your rep learned from your pages, with the first of them.', done)}
<div class="go">${done ? `<a class="btn" href="/b/${id}/setup?step=2">They look right, continue</a><button class="ghost">Read it again</button>` : '<button data-ok>Read my website</button>'}</div>
${more('<button class="link" name="skip" value="1" formnovalidate>I have no website: continue without one</button>')}</form>`,
      right: stage('website', host) };
  },

  2: (biz, { user, host }) => ({ title: 'Your business', why: biz.site_read_at ? 'We filled in what your website says. Check each line.' : 'The basics your rep says on every call.',
    left: `<form method="post" action="/b/${biz.id}/setup/2" data-guide>
${acts([`<label for="bname">Type the name callers hear</label><input type="text" id="bname" name="name" value="${esc(biz.name)}" required maxlength="120" placeholder="Riverside Family Practice">
<label for="bkind">Kind of business</label><select name="kind" id="bkind">${[...new Set([...(biz.kind && !KINDS.includes(biz.kind) ? [biz.kind] : []), ...KINDS])].map((k) => `<option${k === biz.kind ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>`,
      `<label for="bphone">Type the office phone <span class="muted">a caller is put through to it when a person is needed. Leave it empty and your rep takes a message instead</span></label><input type="tel" id="bphone" name="phone" value="${esc(biz.phone)}" placeholder="+1 518 555 0142">`,
      `<label for="baddr">Type the address <span class="muted">optional</span></label><input type="text" id="baddr" name="address" value="${esc(biz.address)}" placeholder="12 Elm Street, Albany">
<label for="tz">Time zone</label><select name="tz" id="tz" data-auto="${biz.step <= 2 && !user.operator ? 1 : 0}">${[...(ZONES.some(([z]) => z === biz.tz) ? [] : [[biz.tz, biz.tz]]), ...ZONES].map(([z, l]) => `<option value="${z}"${z === biz.tz ? ' selected' : ''}>${esc(l)} (${z})</option>`).join('')}</select>`,
      `<label>Tick the days you are open, and set the hours</label><div class="hours">${DAYS.map(([k, n]) => { const h = biz.hours[k]; return `<label class="check"><input type="checkbox" name="open_${k}"${h ? ' checked' : ''}> ${n}</label><input type="time" name="from_${k}" value="${h ? h[0] : '09:00'}" aria-label="${n} opens"><span><input type="time" name="to_${k}" value="${h ? h[1] : '17:00'}" aria-label="${n} closes"></span>`; }).join('')}</div>`])}
${ticks([['name', 'text', 'A name callers hear', 1], ['hours', 'hours', 'At least one open day', 1], ['phone', 'phone', 'A number to put a caller through to']])}
${see('A tick beside every line your rep needs. Then the button opens.', false, { live: true })}
<div class="go"><button data-ok>${biz.step > 6 ? 'Save' : 'Continue'}</button></div></form>
${biz.step > 5 ? more(user.operator ? '<a href="/app/all">Add another business</a>' : '', `<a href="/b/${biz.id}/setup?step=2&way=delete">Delete this business</a>`) : ''}`,
    right: stage('business', host) }),

  3: (biz, { slots, error, tab, google, closed, host }) => {
    // a calendar connected by its Google address: the address is inside the feed's own address
    const fromFeed = (/^https:\/\/calendar\.google\.com\/calendar\/ical\/([^/]+)\/public\/basic\.ics$/.exec(biz.calendar_url) || [])[1];
    const gaddr = google ?? (fromFeed ? decodeURIComponent(fromFeed) : ''), other = fromFeed ? '' : biz.calendar_url;
    const on = tab || (other ? (/outlook|office365|live\.com/.test(other) ? 'outlook' : /icloud/.test(other) ? 'icloud' : /calendar\.google/.test(other) ? 'secret' : 'other') : biz.step > 3 ? 'none' : 'google'); // past this step with no address: they chose to go without a calendar
    const books = biz.booking === 'book' && !closed && !error, asks = biz.booking !== 'book' && biz.step > 3, done = books || asks;
    const free = slots && slots.length ? `Next free times your rep would offer: <b>${slots.map(esc).join(' · ')}</b>.` : 'No free time in the next two weeks inside your opening hours.';
    const btn = (mode, label) => `<div class="go" style="margin:0 0 4px"><button name="mode" value="${mode}" formnovalidate${done ? ' class="ghost"' : ''}>${label}</button></div>`;
    const paste = (mode, label, holder) => `<label for="url_${mode}">${label}</label><input type="url" id="url_${mode}" name="url_${mode}" value="${mode === on ? esc(other) : ''}" placeholder="${holder}">`;
    const panel = (k, html) => `<div data-panel="${k}"${on === k ? '' : ' hidden'}>${html}</div>`;
    const TABS = [['google', 'Google Calendar'], ['outlook', 'Outlook'], ['icloud', 'Apple iCloud'], ['other', 'Another calendar'], ['none', 'No calendar']];
    return { title: 'Connect your calendar', why: 'Your rep reads when you are busy and books callers into the free times. Each booking arrives as a calendar invite in your email.',
      note: `${error ? `<div class="note bad">${esc(error)}</div>` : ''}${closed ? '<div class="note warm"><b>Google says this calendar is still private</b>, so its busy times cannot be read yet. Do 3 and 4 below, wait a few seconds, then press Connect again.</div>' : ''}`,
      left: `<form method="post" action="/b/${biz.id}/setup/3" data-wait="Reading your calendar.">
<div class="tabs" id="tabs">${TABS.map(([k, l]) => `<button type="button" class="ghost${k === on || (k === 'google' && on === 'secret') ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
<label class="row small" style="margin:0 0 16px;font-weight:400">An appointment takes <select name="slot_min" style="width:auto;padding:6px 10px;font-size:14px" aria-label="Length of an appointment">${[15, 20, 30, 45, 60, 90].map((m) => `<option value="${m}"${m === biz.slot_min ? ' selected' : ''}>${m} minutes</option>`).join('')}</select></label>
${panel('google', `${acts([`<label for="gaddr">Write the Google address of your calendar <span class="muted">for your main calendar, the address you sign in to Google with</span></label><input type="email" name="google" id="gaddr" value="${esc(gaddr)}" placeholder="you@gmail.com" autocomplete="email">`,
      `<a class="btn ghost" id="gopen" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/u/0/r/settings">Open this calendar's settings in Google</a><p class="small muted">On a computer. If it opens all settings, click your calendar's name on the left, under "Settings for my calendars".</p>`,
      'Under <b>Access permissions for events</b> tick <b>Make available to public</b>, and press <b>OK</b> on the warning.',
      'In the box next to it choose <b>See only free/busy (hide details)</b>. People then see busy or free, never what for.',
      'Come back here and press <b>Connect my Google calendar</b>.'], books && Boolean(fromFeed))}
${btn('google', books && fromFeed ? 'Check it again' : 'Connect my Google calendar')}${more('<a href="#" data-way="secret">I do not want my busy times to be public</a>')}`)}
${panel('secret', `${acts(['In Google Calendar on a computer, click the gear at the top right, then <b>Settings</b>.',
      'On the left, under "Settings for my calendars", click your calendar\'s name, then <b>Integrate calendar</b>.',
      `Under <b>Secret address in iCal format</b> press the copy button. Only your rep is given it.${paste('secret', 'Paste the secret address here', 'https://calendar.google.com/calendar/ical/.../private-.../basic.ics')}`,
      'Press <b>Connect with the secret address</b>.'], books && on === 'secret')}
${btn('secret', 'Connect with the secret address')}${more('<a href="#" data-way="google">Back to the Google address</a>')}`)}
${panel('outlook', `${acts(['In Outlook on the web, click the gear at the top right (<b>Settings</b>), then <b>Calendar</b>, then <b>Shared calendars</b>.',
      'Under <b>Publish a calendar</b> choose your calendar and <b>Can view when I\'m busy</b>. Press <b>Publish</b>.',
      `Copy the <b>ICS</b> link that appears.${paste('outlook', 'Paste the ICS link here', 'https://outlook.office365.com/owa/calendar/.../calendar.ics')}`, 'Press <b>Connect</b>.'], books && on === 'outlook')}${btn('outlook', 'Connect')}`)}
${panel('icloud', `${acts(['Open <b>icloud.com/calendar</b> on a computer and sign in.', 'Hold the pointer over your calendar in the list on the left and click the small share button beside its name.',
      `Turn on <b>Public Calendar</b> and press <b>Copy</b>. Only your rep is given the link.${paste('icloud', 'Paste the link here', 'webcal://p01-caldav.icloud.com/published/2/...')}`, 'Press <b>Connect</b>.'], books && on === 'icloud')}${btn('icloud', 'Connect')}`)}
${panel('other', `${acts(['In your calendar, look under sharing, publishing or subscribing for its <b>iCal link</b>. It usually ends in .ics.',
      `Copy it.${paste('other', 'Paste the iCal link here', 'https://.../calendar.ics')}`, 'Press <b>Connect</b>.'], books && on === 'other')}${btn('other', 'Connect')}`)}
${panel('none', `<p style="margin:0 0 14px">No calendar to connect? Your rep still handles appointments. Pick one:</p>
<div class="go" style="margin:0 0 4px"><button class="ghost" name="mode" value="hours" formnovalidate>Book into my opening hours</button><button class="ghost" name="mode" value="request" formnovalidate>Do not book: take requests, I confirm</button></div>`)}
<div style="margin-top:18px">${see(books ? `${biz.calendar_url ? `Connected${fromFeed ? ` to ${esc(decodeURIComponent(fromFeed))}` : ''}.` : 'Your rep books into your opening hours, with no outside calendar.'} ${free}`
        : asks ? 'Your rep takes appointment requests, and you confirm the time yourself.' : 'Connected, and the next free times your rep would offer.', books, { label: asks ? 'As it is now' : '' })}</div>
${done ? `<div class="go"><a class="btn" href="/b/${biz.id}/setup?step=4">Continue</a></div>` : ''}</form>`,
      right: [['google', 'calendar'], ['secret', 'secret'], ['outlook', 'outlook'], ['icloud', 'icloud'], ['other', 'other'], ['none', 'nocal']].map(([k, scene]) => panel(k, stage(scene, host))).join('') };
  },

  4: (biz, { user, msg, bad, host }) => {
    const to = biz.notify_pending || biz.notify_email || biz.owner_email, sent = Boolean(msg) && !bad, after = sent || (!user.operator && Boolean(biz.notify_pending));
    return { title: 'Where should your rep report?', why: 'Every message and every booking is emailed the moment it happens, with the caller\'s number.', msgInSee: sent,
      note: biz.notify_pending ? `<div class="note warm">We sent a confirmation link to ${esc(biz.notify_pending)}. Until it is clicked, email goes to ${esc(biz.notify_email || biz.owner_email)}.</div>` : '',
      left: `<form method="post" action="/b/${biz.id}/setup/4" data-guide data-wait="${user.operator ? 'Sending the test email.' : 'Saving.'}">
${acts([`<label for="nemail">Type the email address your rep reports to</label><input type="email" id="nemail" name="notify_email" value="${esc(to)}" required placeholder="you@yourbusiness.com">`,
        ...(user.operator ? [`<label for="oemail">Type the owner's sign in address <span class="muted">optional. The owner can then sign in here with a link by email, and sees only this business</span></label><input type="email" id="oemail" name="owner_email" value="${esc(biz.owner_email)}">`] : []),
        `<label class="check"><input type="checkbox" name="notify_every_call"${biz.notify_every_call ? ' checked' : ''}> Also send a summary of every phone call, even when nothing was booked</label>
<label class="check" style="margin-top:10px"><input type="checkbox" name="mail_callers"${biz.mail_callers ? ' checked' : ''}> Let ${esc(biz.rep_name)} email a caller: a booking confirmation, or facts they ask for</label>
<p class="small muted">It goes out from this address with a hidden copy to you. Your rep never writes it freely: it holds only the booking, or your own facts.</p>`,
        `Press <b>${user.operator ? 'Send a test email' : 'Save'}</b>${user.operator ? ', then look in that inbox' : ''}.`], sent)}
${sent ? '' : ticks([['notify_email', 'email', 'An address that can get email', 1]])}
${see(sent ? `${esc(msg)} Not there? Look in the spam folder, then check the address and send it again.` : user.operator ? 'A test email from AI Rep in that inbox, within a minute.' : 'Your sign in address works right away. Another address gets a link to confirm first.', sent)}
<div class="go">${after ? `<a class="btn" href="/b/${biz.id}/setup?step=5">${sent && user.operator ? 'It arrived, continue' : 'Continue'}</a><button class="ghost">${user.operator ? 'Send it again' : 'Save again'}</button>` : `<button data-ok>${user.operator ? 'Send a test email' : 'Save'}</button>`}</div></form>`,
      right: stage('email', host) };
  },

  // the Try it window itself, inside the card: the button, the voice, the words as they are spoken, and under them what the rep did
  5: (biz, { host }) => ({ title: `Meet ${esc(biz.rep_name)}`, why: 'This is the rep your callers get. Talk to it out loud, the way a caller would. Bookings and messages are real unless Practice is ticked.', talk: true,
    left: `${acts([`Press <b>Talk to ${esc(biz.rep_name)}</b>.`, 'Press <b>Allow</b> when the browser asks for the microphone.', 'Ask: <b>What are your hours?</b>', `Ask to come in ${biz.booking === 'book' ? 'Monday morning' : 'this week'}.`, 'Press <b>Hang up</b>.'])}
${tryWidget(biz, { lean: true })}
${see(`${esc(biz.rep_name)}'s words and yours as they are spoken, and under them what it did: looked up, booked, wrote down.`, false, { attr: ' data-heard="1"' })}
<div class="go"><a class="btn" href="/b/${biz.id}/setup?step=6">It sounds right, continue</a></div>
${more(`<a href="/b/${biz.id}/setup?step=5&way=rep">Change its name, its greeting or its rules</a>`, `<a href="/b/${biz.id}/knowledge">A wrong answer? Fix the fact</a>`)}`,
    right: stage('meet', host) }),

  // The phone line. The operator connects a spare Android phone (the square has a screen of its own); an owner asks for a number.
  6: (biz, { user, others = [], host }) => {
    const s = lineState(biz), id = esc(biz.id), rep = esc(biz.rep_name), live = biz.line_status === 'live', real = s.mode === 'real';
    const act = (what, label, cls = '') => `<form method="post" action="/b/${id}/line/code"><input type="hidden" name="do" value="${what}"><button${cls ? ` class="${cls}"` : ''}>${label}</button></form>`;
    const dash = `<a class="btn" href="/b/${id}">Done, open the dashboard</a>`, phone = `<b>${esc(s.device || 'The Android phone')}</b>${s.android ? ` (Android ${esc(s.android)})` : ''}`;
    const number = live ? see(`Live on <b>${esc(biz.line_number)}</b>. Forward the office number to this one, or give it out directly.`, true) : '';
    if (!user.operator) return { title: `Give ${rep} a phone line`, why: `Happy with how ${rep} answers? It gets a phone number of its own, and you forward your office line to that number, all day or only after hours.`,
      left: live ? `${number}<div class="go">${dash}</div>`
        : biz.line_status === 'requested' ? `${see('Your number is being set up. You get an email when it answers.', false, { label: 'Requested' })}<div class="go">${dash}</div>`
          : `${acts(['Press <b>Request my phone line</b>.', 'We set the number up and email you when it answers.', 'Forward your office line to it.'])}
${see('Requested, and then an email from us with your number.')}<form method="post" action="/b/${id}/line" class="go"><button>Request my phone line</button></form>${more(`<a href="/b/${id}">Not yet, open the dashboard</a>`)}`,
      right: stage('request', host) };
    const stale = s.code && s.seen_at && !s.connected, waiting = s.code && !s.seen_at;
    // a phone that answers for another business: one press moves it here, and nothing has to be done on the phone
    const there = others.map((o) => ({ ...o, ...lineState(o) })).sort((a, b) => b.connected - a.connected)[0];
    const move = there ? `<form method="post" action="/b/${id}/line/code"><input type="hidden" name="do" value="move"><input type="hidden" name="from" value="${esc(there.id)}"><button>Move the phone here</button></form>` : '';
    return { title: `Give ${rep} a phone line`, why: `A spare Android phone with a SIM card becomes the line: ${rep} picks up every call to that phone.`,
      left: `${acts(['Take a spare Android phone with a SIM card, with the <b>Phone Line</b> app on it.', 'Press <b>Connect a phone</b> here. A square code appears.', 'In the app, tap <b>Connect AI Rep</b> and point the phone at the square.'], s.connected)}
${s.connected ? see(`${phone} is connected${real ? ' and answers for real' : ', in practice'}. ${rep} picks up every call to it. Last heard from it ${ago(s.seen_at)}.${real ? '' : ' In practice nothing is booked, saved or emailed: switch the line to real when you are happy.'}`, true)
        : stale ? see(`${phone} was last heard from ${ago(s.seen_at)}. Is the phone on and online, with the line running?`, 'warm', { label: 'Not answering' })
          : waiting ? see('A code was made and no phone has checked in with it yet. The square is shown once: show a new one if it is gone.', false, { label: 'Waiting for the phone' })
            : there ? see(`<b>${esc(there.device || 'An Android phone')}</b> answers for <b>${esc(there.name || 'another business')}</b> right now${there.connected ? '' : ', and was not heard from lately'}. Press <b>Move the phone here</b> and it answers for ${esc(biz.name || 'this business')} instead. Nothing to do on the phone.`, false, { label: 'Your phone is on another business' })
              : see('Connected, with the name of your phone.')}${number}
<div class="go">${s.connected ? `${dash}${act('new', 'Connect another phone', 'ghost')}${act('off', 'Disconnect', 'ghost')}`
        : stale ? `${act('new', 'Connect it again')}${act('off', 'Disconnect', 'ghost')}` : waiting ? `${act('new', 'Show a new square')}${act('off', 'Cancel', 'ghost')}` : there ? `${move}${act('new', 'Connect another phone', 'ghost')}` : act('new', 'Connect a phone')}</div>
${more('<a href="/phone" target="_blank">No app on the phone: use a cable</a>', `<a href="/b/${id}/setup?step=6&way=carrier">Use a number from a phone carrier instead</a>`)}`,
      right: stage('phone', host) };
  },
};

// Settings, OpenAI (the operator's): the key every call runs on. What OpenAI says about it is asked by the page itself (/api/openai),
// so the page is there at once. The money left on the account is not something OpenAI tells a key: the page links to where it shows.
STEP[7] = (biz, { ai, host }) => {
  const k = ai.key, u = ai.used, n = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`;
  return { title: 'OpenAI', why: 'Every call listens, thinks and speaks with this key, and OpenAI bills what the calls use to its account. It is one key for the whole install.',
    left: `<dl class="kv" style="margin:0 0 20px"><dt>The key</dt><dd>${k.ends ? `<code>sk-…${esc(k.ends)}</code> <span class="small muted">${k.from === 'app' ? `put in here ${ago(k.since)}` : 'from the installer'}</span>` : 'None yet'}</dd>
<dt>It works</dt><dd id="ai-ok">Asking OpenAI…</dd><dt>Tokens it can use</dt><dd id="ai-left">…</dd>
<dt>Money left</dt><dd><a href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noopener">See it at OpenAI</a> <span class="small muted">OpenAI shows it only there</span></dd>
<dt>Last 30 days</dt><dd>${n(u.phone, 'phone call')}, ${n(u.web, 'call')} in the browser, ${n(u.text, 'typed call')}</dd>
<dt>Models</dt><dd><code>${esc(ai.live)}</code> speaks, <code>${esc(ai.brain)}</code> thinks</dd></dl>
<form method="post" action="/b/${biz.id}/setup/7" data-wait="Trying it.">
${acts(['Open <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener"><b>API keys</b></a> at OpenAI and press <b>Create new secret key</b>.',
      '<label for="aikey">Paste the new key here <span class="muted">kept encrypted, never shown again</span></label><input type="password" id="aikey" name="key" required autocomplete="off" placeholder="sk-..." style="width:100%;font:inherit;font-size:15px;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink)">',
      'Press <b>Try it and save</b>. A key that does not work is not saved, and the old one stays.'])}
${see('Saved, and "It works: Yes" above.')}
<div class="go"><button>Try it and save</button></div></form>
${k.from === 'app' ? `<form method="post" action="/b/${biz.id}/setup/7" class="go" style="margin-top:12px"><input type="hidden" name="do" value="back"><button class="ghost">Use the installer's key again</button></form>` : ''}`,
    right: stage('openai', host) };
};
function openaiClient() {
  const ok = document.getElementById('ai-ok'), left = document.getElementById('ai-left'), n = (x) => Number(x).toLocaleString('en-US');
  const pill = (cls, text, more) => { ok.innerHTML = '<span class="pill ' + cls + '"></span> <span class="small muted"></span>'; ok.firstChild.textContent = text; ok.lastChild.textContent = more || ''; };
  fetch('/api/openai').then((r) => r.json()).then((r) => {
    if (r.error) { pill('hot', r.reason === 'key' ? 'OpenAI does not know it' : 'No answer', r.reason === 'key' ? 'Make a new one below.' : r.error); left.textContent = 'Not known'; return; }
    if (!r.credit) pill('hot', 'Out of credit', 'Calls fail until you add some at OpenAI.');
    else if (r.missing.length) pill('warm', 'Works in part', 'It can not use ' + r.missing.join(' and ') + '.');
    else if (!r.ok) pill('warm', 'OpenAI said no', r.reason); else pill('good', 'Yes', '');
    left.textContent = r.tokens_left == null ? 'Not known' : n(r.tokens_left) + ' of ' + n(r.tokens_limit) + ' a minute';
  }).catch(() => { pill('warm', 'No answer', 'Load the page again.'); left.textContent = 'Not known'; });
}

// the rep's name, greeting and rules: a screen of step 5 on the way in, a card on the rep's own page afterwards
export const repFields = (biz) => [`<label for="rname">Type your rep's name</label><input type="text" id="rname" name="rep_name" value="${esc(biz.rep_name)}" required maxlength="30">`,
      `<label for="rgreet">Type the greeting <span class="muted">the first thing a caller hears. Leave empty for the standard one</span></label><input type="text" id="rgreet" name="greeting" value="${esc(biz.greeting)}" maxlength="240" placeholder="Thanks for calling ${esc(biz.name)}. This is ${esc(biz.rep_name)}. How can I help?">
<label class="check" style="margin-top:12px"><input type="checkbox" name="announce_ai"${biz.announce_ai ? ' checked' : ''}> Say in the standard greeting that it is an AI assistant</label>
<p class="small muted">Off: it does not bring it up. Either way, a caller who asks whether they are talking to a person is told it is an AI assistant, and it never says it is a person.</p>`,
      `<label for="rnotes">Write what it must always or never do <span class="muted">in your own words</span></label><textarea id="rnotes" name="notes" maxlength="2000" placeholder="New patients get a 60 minute visit. Never quote a price for surgery. Calls about billing are a message for Dana.">${esc(biz.notes)}</textarea>`];

// Another way to do a step, or a setting of it: a screen of its own, reached by one plain link on the step. Keyed "<step>:<way>".
const WAY = {
  '2:delete': (biz) => ({ title: 'Delete this business', why: 'It removes the business and everything its rep kept: facts, calls, messages, appointments. This cannot be undone.',
    left: `<form method="post" action="/b/${biz.id}/delete" class="go" onsubmit="return confirm('Delete this business with its facts, calls, messages and appointments? This cannot be undone.')"><button>Delete everything</button></form>${more(`<a href="/b/${biz.id}/setup?step=2">Keep it, go back</a>`)}` }),

  '5:rep': (biz, { host }) => ({ title: `${esc(biz.rep_name)}'s name, greeting and rules`, why: 'What callers hear first, and what your rep always or never does.',
    left: `<form method="post" action="/b/${biz.id}/setup/5">
${acts([...repFields(biz), 'Press <b>Save</b>. It takes you back to the call, to hear it.'])}
${see('Saved, and your rep answers with the new words from the next call on.')}
<div class="go"><button>Save</button></div></form>${more(`<a href="/b/${biz.id}/setup?step=5">Back without saving</a>`)}`,
    right: stage('rep', host) }),

  '6:carrier': (biz, ctx) => (!ctx.user.operator ? STEP[6](biz, ctx) : { title: 'A number from a phone carrier', why: 'The other way to a phone line: a number from a carrier that reaches the rep through your OpenAI project. The README has the steps, under "Connect a phone number".',
    left: `${biz.line_status === 'requested' ? `<div class="row" style="margin:0 0 14px">${pill('The owner asked for a line', 'warm')}</div>` : ''}<form method="post" action="/b/${biz.id}/line/set">
${acts([`<label for="lnum">Type the number once it is connected</label><input type="tel" id="lnum" name="line_number" value="${esc(biz.line_number)}" placeholder="+15550100142">`,
      `<label for="lstat">Set where it stands</label><select name="line_status" id="lstat">${[['none', 'Not connected'], ['requested', 'Being set up'], ['live', 'Live']].map(([v, l]) => `<option value="${v}"${v === biz.line_status ? ' selected' : ''}>${l}</option>`).join('')}</select>`,
      'Press <b>Save</b>.'])}
${see(biz.line_status === 'live' ? `Live on <b>${esc(biz.line_number)}</b>. Forward the office number to this one, or give it out directly.` : 'Live, with the number, on the phone line step and on the list of businesses.', biz.line_status === 'live')}
<div class="go"><button>Save</button></div></form>${more(`<a href="/b/${biz.id}/setup?step=6">Back to the Android phone</a>`)}` }),
};

function client() {
  // one click, then the button waits and says what is going on: reading a website takes a while
  for (const f of document.querySelectorAll('form[data-wait]')) f.addEventListener('submit', (e) => { const b = e.submitter || f.querySelector('button'); if (b && !['request', 'hours', '1'].includes(b.value)) { setTimeout(() => { for (const x of f.querySelectorAll('button')) x.disabled = true; }, 0); b.textContent = f.dataset.wait; } });
  // the Calendar step: one panel per kind of calendar on the left, and its own machine on the right, played from its start
  const show = (tab) => {
    for (const x of document.querySelectorAll('#tabs [data-tab]')) x.classList.toggle('on', x.dataset.tab === (tab === 'secret' ? 'google' : tab));
    for (const p of document.querySelectorAll('[data-panel]')) { p.hidden = p.dataset.panel !== tab; const again = !p.hidden && p.querySelector('.mach .again'); if (again) again.click(); }
  };
  for (const b of document.querySelectorAll('#tabs [data-tab]')) b.addEventListener('click', () => show(b.dataset.tab));
  for (const a of document.querySelectorAll('[data-way]')) a.addEventListener('click', (e) => { e.preventDefault(); show(a.dataset.way); });
  // Google's settings page of one calendar has that calendar's address in its own address, so the button can open exactly it
  const g = document.getElementById('gaddr');
  if (g) {
    const aim = () => { const v = g.value.trim().toLowerCase(), ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); document.getElementById('gopen').href = 'https://calendar.google.com/calendar/u/0/r/settings' + (ok ? '/calendar/' + btoa(v).replace(/=+$/, '') : ''); };
    g.addEventListener('input', aim); aim();
  }
  // the browser's own time zone, the first time through
  const tz = document.getElementById('tz');
  if (tz && tz.dataset.auto === '1') { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (z && ![...tz.options].some((o) => o.value === z)) tz.add(new Option(z, z)); if (z) tz.value = z; } catch (e) { /* keep the default */ } }
  // Meet your rep: its check turns true once the caller's own words are on the screen
  const chat = document.getElementById('chat'), heard = document.querySelector('.see[data-heard]');
  if (chat && heard) new MutationObserver(() => { if (chat.querySelector('.msg.caller')) heard.classList.add('on'); }).observe(chat, { childList: true });
  // check by check: the page ticks what is filled in, lights "You should now see" and opens the main button only when what is
  // needed is there
  const f = document.querySelector('form[data-guide]'); if (!f) return;
  const RULE = { text: (v) => v.trim().length > 1, site: (v) => /[^\s.]\.[^\s.]{2,}/.test(v.trim()), phone: (v) => v.replace(/\D/g, '').length >= 7, email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), hours: () => Boolean(f.querySelector('.hours input[type=checkbox]:checked')) };
  const ok = f.querySelector('[data-ok]'), box = f.querySelector('.see[data-live]');
  const check = () => {
    let all = true;
    for (const t of f.querySelectorAll('[data-tick]')) { const el = f.elements[t.dataset.tick], good = RULE[t.dataset.rule](el ? el.value : ''); t.classList.toggle('yes', good); if (!good && t.dataset.need) all = false; }
    if (ok) ok.disabled = !all; if (box) box.classList.toggle('on', all);
  };
  f.addEventListener('input', check); f.addEventListener('change', check); check();
}

export function setupPage(biz, step, ctx) {
  if (ctx.lineCode) return shell({ title: 'Connect a phone', user: ctx.user, biz: null, narrow: true, body: connectPhone(biz, ctx.lineCode) });
  const settings = biz.step > 6, lineDone = lineState(biz).connected || biz.line_status === 'live';
  ctx = { ...ctx, host: ctx.host || 'your AI Rep' };
  // on the way in: dots (done, now, to come). Afterwards four of the pages are the settings, by name
  const pills = ctx.user.operator ? [...SETTINGS, OPENAI] : SETTINGS;
  const bar = settings ? `<div class="steps">${pills.map(([n, s]) => (n === step && !ctx.way ? `<span class="on">${s}</span>` : `<a href="/b/${biz.id}/setup?step=${n}" class="${n === step ? 'on' : 'done'}">${s}</a>`)).join('')}</div>`
    : `<ol class="gdots" aria-label="Steps">${STEPS.map((s, i) => { const n = i + 1, done = n === 6 ? lineDone : n < biz.step; return n === step ? `<li class="now" aria-current="step" title="${s}">${n}</li>` : n <= Math.min(biz.step, 6) ? `<li${done ? ' class="done"' : ''} title="${s}"><a href="/b/${biz.id}/setup?step=${n}" aria-label="Step ${n}: ${s}">${done ? '✓' : n}</a></li>` : `<li title="${s}">${n}</li>`; }).join('')}</ol>`;
  const r = (WAY[`${step}:${ctx.way || ''}`] || STEP[step])(biz, ctx);
  const note = ctx.msg && !(r.msgInSee && !ctx.bad) ? `<div class="note ${ctx.bad ? 'bad' : 'ok'}">${esc(ctx.msg)}</div>` : '';
  const name = (settings && (pills.find(([n]) => n === step) || [])[1]) || STEPS[step - 1];
  const card = `<section class="card"><p class="micro">${settings ? 'Settings' : `Step ${step} of ${STEPS.length}`} / ${name}</p><h1>${r.title}</h1><p class="lead">${r.why}</p>${note}${r.note || ''}${r.left}</section>`;
  return shell({ title: `${settings ? 'Settings' : 'Setup'}: ${name}`, user: ctx.user, biz: biz.step > 5 ? biz : null, on: 'Settings',
    body: `<style>${GUIDE}${r.right ? STAGE_CSS : ''}</style>${bar}${r.right ? `<div class="g">${card}<aside>${r.right}</aside></div>` : `<div class="g1">${card}</div>`}`,
    script: `(${client})();${step === 7 ? `(${openaiClient})();` : ''}${r.right ? stageScript(scenes(biz, { operator: Boolean(ctx.user.operator), host: ctx.host })) : ''}${r.talk ? tryScript : ''}` });
}
