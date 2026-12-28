// The project's own page, shown at / only on our site (LANDING=1 in its deploy.json; an install has no front page). Built in the
// manner of ctpat.nyyon.com and book.nyyon.com: a floating nav, a centered two tone hero
// with ONE button, the product in a large dark window (here a call playing out, drawn in HTML), a step strip that switches the
// call, then a bento of small interface pieces drawn in HTML, the install, a black band, questions, a closing button.
// Headings never animate. Copy rules: plain words, no dashes, and only claims that are true of the product today.
import { esc, CSS, FONTS, LOGO, FAVICON } from './ui.js';

const SITE = 'https://rep.nyyon.com', REPO = 'https://github.com/LevNyyon/airep';

const LCSS = `html{scroll-behavior:smooth}body{font-size:17px;line-height:1.6;background-image:none}
.wrap{max-width:1160px;margin:0 auto;padding:0 28px}.label{font-family:'JetBrains Mono',ui-monospace,monospace;font-size:11px;font-weight:500;text-transform:uppercase;letter-spacing:.14em;color:var(--mute)}
p.label,.head p.label,.tile p.label{font-size:11px;line-height:1.5;margin:0;max-width:none;color:var(--mute)}.band p.label{color:#A8A29E}.dim{color:#A8A29E}.mono{font-family:'JetBrains Mono',ui-monospace,monospace}
.navbar{position:sticky;top:14px;z-index:6;max-width:1160px;margin:14px auto 0;padding:0 20px}
.navbar .in{display:flex;align-items:center;justify-content:space-between;gap:16px;height:60px;padding:0 10px 0 18px;border:1px solid var(--line);border-radius:16px;background:var(--glass);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.navbar .brand{gap:10px}.navbar .brand .wm{font-size:15px;letter-spacing:0;font-weight:600}.navbar .sep{width:1px;height:18px;background:var(--line);margin:0 4px}.navbar .prod{font-size:14px;color:var(--mute);font-weight:500}
.beta{font-family:'JetBrains Mono',ui-monospace,monospace;font-size:9px;text-transform:uppercase;letter-spacing:.1em;border:1px solid var(--line);border-radius:999px;padding:1px 7px;margin-left:6px;color:var(--mute);background:var(--card)}
.navbar .links{display:flex;gap:28px}.navbar .links a{font-size:14px;color:var(--mute);text-decoration:none;font-weight:500}.navbar .links a:hover{color:var(--ink)}.navbar .right{display:flex;align-items:center;gap:18px}
.lbtn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:50px;padding:0 24px;border-radius:12px;font-weight:600;font-size:16px;text-decoration:none;border:1px solid var(--ink);cursor:pointer;font-family:inherit;background:var(--ink);color:var(--paper);white-space:nowrap}
.lbtn:hover{opacity:.86}.lbtn.sm{height:40px;padding:0 16px;font-size:14px;border-radius:10px}.lbtn i{font-style:normal;font-family:'JetBrains Mono',ui-monospace,monospace;font-weight:400}
.quiet{font-weight:500;font-size:14px;color:var(--ink);text-decoration:none;background:none;border:0;padding:0;cursor:pointer;font-family:inherit;white-space:nowrap}.quiet:hover{opacity:.6}
.hero{position:relative;text-align:center;margin-top:-74px;padding:150px 0 72px;background-image:linear-gradient(to right,rgba(var(--grid),.05) 1px,transparent 1px),linear-gradient(to bottom,rgba(var(--grid),.05) 1px,transparent 1px);background-size:56px 56px;border-bottom:1px solid var(--line)}
.badge{display:inline-flex;align-items:center;gap:10px;height:34px;padding:0 14px 0 12px;border:1px solid var(--line);border-radius:999px;background:var(--card);font-family:'JetBrains Mono',ui-monospace,monospace;font-size:12px;letter-spacing:.02em;color:var(--ink)}
.badge i{width:7px;height:7px;border-radius:50%;background:var(--green);display:block}.badge span{color:var(--mute)}
.hero h1{font-size:clamp(40px,6vw,72px);line-height:1.04;font-weight:600;letter-spacing:-.042em;margin:28px auto 22px;max-width:1040px}.hero p.sub{font-size:19px;line-height:1.55;color:var(--mute);max-width:640px;margin:0 auto}
.act{display:flex;justify-content:center;align-items:center;gap:22px;margin-top:32px;flex-wrap:wrap}.act .fine{font-size:14px;color:var(--mute)}
.win{margin:56px auto 0;max-width:1080px;border-radius:18px;background:#0A0A0A;overflow:hidden;text-align:left;padding:0 10px 10px}
.win .bar{display:flex;align-items:center;justify-content:space-between;gap:12px;height:46px;padding:0 8px;color:#A8A29E;font-family:'JetBrains Mono',ui-monospace,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.win .dots{display:flex;gap:7px}.win .dots i{width:10px;height:10px;border-radius:50%;background:#3F3F46;display:block}
.win .live{display:flex;align-items:center;gap:8px;color:#D6D3D1}.win .live i{width:8px;height:8px;border-radius:50%;background:#22A06B;display:block}
.stage{display:grid;grid-template-columns:1.45fr 1fr;background:var(--paper);border-radius:10px;height:470px;overflow:hidden;border:1px solid #27272A}
.talk{display:flex;flex-direction:column;justify-content:flex-end;gap:10px;padding:22px 24px;overflow:hidden;font-size:16px}
.talk .msg{max-width:84%;font-size:16px}.talk .msg.rep{background:var(--card)}.talk .did{font-size:12px;padding:6px 11px}
.inbox{border-left:1px solid var(--line);background:var(--card);padding:22px 20px;display:flex;flex-direction:column;gap:12px;overflow:hidden}
.mail{border:1px solid var(--line);border-radius:12px;padding:14px 16px;background:var(--paper)}.mail .from{font:500 10px 'JetBrains Mono',ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--mute);display:flex;justify-content:space-between;gap:8px}
.mail b{display:block;font-size:15px;font-weight:600;margin:8px 0 4px;line-height:1.3}.mail p{margin:0;font-size:14px;color:var(--mute);line-height:1.5}.mail .att{display:inline-block;margin-top:10px;font:500 11px 'JetBrains Mono',ui-monospace,monospace;border:1px solid var(--line);border-radius:6px;padding:3px 8px;background:var(--card)}
.in-a{animation:rise .28s ease-out both}@keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;max-width:1080px;margin:16px auto 0;text-align:left}
.strip button{background:none;border:0;border-top:2px solid var(--line);border-radius:0;padding:12px 2px 0;font:500 14px Inter,system-ui,sans-serif;color:var(--mute);cursor:pointer;display:flex;gap:10px;align-items:baseline;text-align:left}
.strip button b{font:500 11px 'JetBrains Mono',ui-monospace,monospace;color:#A8A29E}.strip button:hover{opacity:1;color:var(--ink)}.strip button.on{border-color:var(--ink);color:var(--ink)}
section.sec{padding:112px 0 0}.sec.white{background:var(--card);border-bottom:1px solid var(--line);padding-bottom:112px}
.head{text-align:center;max-width:980px;margin:0 auto 56px}.head h2,.fin h2{font-size:clamp(28px,3.7vw,44px);line-height:1.1;font-weight:600;letter-spacing:-.034em;margin:16px 0 18px}.head p{font-size:18px;color:var(--mute);margin:0 auto;max-width:660px}
.vs{display:grid;grid-template-columns:1fr 1fr;gap:16px;max-width:940px;margin:0 auto}
.tile{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:28px;min-width:0}.sec.white .tile{background:var(--paper)}
.tile h3{font-size:20px;font-weight:600;letter-spacing:-.02em;line-height:1.25;margin:0 0 6px}.tile p{margin:0;color:var(--mute);font-size:15px;line-height:1.55}.tile .ui{margin-top:24px}
.bento{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px}.s2{grid-column:span 2}.s3{grid-column:span 3}.s4{grid-column:span 4}
.frag{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;font-size:14px}
.frag .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.frag .t{font-weight:600}.frag p{color:var(--ink);font-size:14px;margin:10px 0 0}
.rows>div{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:11px 0;border-top:1px solid var(--line);font-size:14px}.rows>div:first-child{border-top:0;padding-top:0}.rows>div:last-child{padding-bottom:0}
.rows .h{font:400 12px 'JetBrains Mono',ui-monospace,monospace;color:var(--mute);white-space:nowrap}.rows span:first-child{min-width:0}
.duo{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}
.slots{display:flex;gap:8px;flex-wrap:wrap}.slots span{font:500 13px 'JetBrains Mono',ui-monospace,monospace;border:1px solid var(--ink);border-radius:8px;padding:7px 11px}.slots span.x{border-color:var(--line);color:var(--mute);text-decoration:line-through}
.term{background:#0A0A0A;color:#FAFAF9;border-radius:12px;padding:18px 20px;font:400 13px/1.9 'JetBrains Mono',ui-monospace,monospace;overflow-x:auto}.term div{display:flex;justify-content:space-between;gap:16px;white-space:nowrap}.term span{color:#A8A29E}.term b{font-weight:500}.term .c{color:#78716C}
.bub{display:flex;flex-direction:column;gap:8px}.bub .msg{max-width:92%;font-size:14px}
.how{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.how div{border-top:2px solid var(--ink);padding-top:18px}.how b{display:block;font:500 12px 'JetBrains Mono',ui-monospace,monospace;color:var(--mute);letter-spacing:.1em;margin-bottom:14px}.how h3{font-size:19px;font-weight:600;letter-spacing:-.02em;margin:0 0 6px}.how p{margin:0;color:var(--mute);font-size:15px}
.band{background:#0A0A0A;color:#FAFAF9;margin-top:112px;padding:104px 0}.band .head{margin-bottom:48px}.band .head h2{color:#FAFAF9}.band .label{color:#A8A29E}
.band .three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.band .three div{border:1px solid #292524;border-radius:16px;padding:24px}.band .three b{display:block;font-size:17px;font-weight:600;margin-bottom:6px}.band .three span{color:#A8A29E;font-size:15px}
.faq{max-width:760px;margin:0 auto;border-top:1px solid var(--line)}.faq details{border-bottom:1px solid var(--line);padding:18px 0}.faq summary{cursor:pointer;font-weight:600;font-size:17px;list-style:none;display:flex;justify-content:space-between;gap:16px}.faq summary::-webkit-details-marker{display:none}
.faq summary:after{content:'+';font-family:'JetBrains Mono',ui-monospace,monospace;color:var(--mute)}.faq details[open] summary:after{content:'\\2212'}.faq p{margin:10px 0 0;color:var(--mute);font-size:16px}
.fin{text-align:center;padding:112px 0}.fin h2{margin:24px auto 30px;max-width:820px}
footer.site{border-top:1px solid var(--line);padding:24px 0 40px}footer.site .wrap{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}footer.site a{color:var(--mute)}
.cmd{max-width:760px;margin:0 auto 20px;background:#0A0A0A;color:#FAFAF9;border-radius:14px;padding:22px 26px;font:400 15px/2 'JetBrains Mono',ui-monospace,monospace;overflow-x:auto;white-space:nowrap}.cmd span{color:#78716C;user-select:none}
.needs{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;max-width:900px;margin:0 auto 56px}.needs span{font:500 12px 'JetBrains Mono',ui-monospace,monospace;border:1px solid var(--line);border-radius:999px;padding:6px 13px;background:var(--card);color:var(--mute)}.needs b{color:var(--ink);font-weight:500}
@media (max-width:920px){.navbar .links{display:none}.bento{grid-template-columns:1fr 1fr}.s2,.s3,.s4{grid-column:span 2}.how{grid-template-columns:1fr 1fr;gap:28px 16px}.band .three{grid-template-columns:1fr}section.sec{padding-top:80px}.sec.white{padding-bottom:80px}.band{margin-top:80px;padding:80px 0}.fin{padding:80px 0}.head{margin-bottom:40px}
.stage{grid-template-columns:1fr;height:auto}.talk{height:400px}.inbox{border-left:0;border-top:1px solid var(--line);min-height:150px}}
@media (max-width:640px){.wrap{padding:0 20px}.win{padding:0 6px 6px;margin-top:40px;border-radius:12px}.win .bar{height:38px}.win .bar .where{display:none}.stage{border-radius:7px}.talk{padding:16px 14px;height:380px}.talk .msg{font-size:15px;max-width:90%}.inbox{padding:16px 14px}
.navbar{padding:0 12px;top:10px}.navbar .in{height:54px;padding:0 8px 0 14px}.navbar .sep,.navbar .prod{display:none}.navbar .right{gap:12px}.hero{padding:124px 0 56px}.hero p.sub{font-size:17px}
.strip{display:flex;overflow-x:auto;scrollbar-width:none;gap:14px}.strip::-webkit-scrollbar{display:none}.strip button{flex:none}
.vs,.duo,.how{grid-template-columns:1fr}.bento{grid-template-columns:1fr}.s2,.s3,.s4{grid-column:auto}.tile{padding:22px}.lbtn{height:48px}}`;

// The four calls of the hero window. Each line: [who, words] with who = rep | caller | did (a thing the rep did) | mail (what
// lands in the owner's inbox: [subject, body, attachment]). Every line is something the product does today.
const HELLO = 'Thanks for calling Riverside Family Practice. This is Riley. How can I help?';
const SCENES = [
  { name: 'Books a visit', where: 'Saturday, 9:14 AM · office closed', lines: [
    ['rep', HELLO], ['caller', 'When can I get in with Dr. Reyes? Mornings are best.'], ['did', 'calendar · 3 free on Monday'],
    ['rep', 'Monday morning I have eight, nine thirty or eleven. Which one works?'], ['caller', 'Nine thirty. John Carter, 518 555 0142.'],
    ['did', 'booked · Monday, January 4, 9:30 AM'], ['mail', ['Booked: John Carter, Monday, January 4 at 9:30 AM', 'Phone: 518 555 0142. Riley booked this on a call. Accept the invite to put it on your calendar.', 'invite.ics']],
    ['rep', 'You are booked with Dr. Reyes for Monday at nine thirty, John.']] },
  { name: 'Takes a message', where: 'Tuesday, 12:40 PM · lunch', lines: [
    ['rep', HELLO], ['caller', 'The pharmacy will not fill my prescription. They say it needs a prior authorization.'],
    ['rep', 'I can pass that to the office. Which medication, and which pharmacy?'], ['caller', 'Nurtec, at the CVS on Central Avenue. Maria Lopez, 518 555 0199.'],
    ['rep', 'So: Nurtec needs a prior authorization, CVS on Central Avenue, call Maria at 518 555 0199. Right?'], ['caller', 'Yes.'],
    ['did', 'message saved and emailed'], ['mail', ['Message from Maria Lopez, 518 555 0199', 'The pharmacy will not fill her Nurtec without a prior authorization. Pharmacy: CVS, Central Avenue.', '']],
    ['rep', 'Done. The office has it.']] },
  { name: 'Answers a question', where: 'Wednesday, 4:05 PM · front desk on another line', lines: [
    ['rep', HELLO], ['caller', 'Do you take Aetna?'], ['rep', 'We are out of network with every plan. You pay at the visit and get a superbill to send to Aetna.'],
    ['caller', 'How much is a first visit?'], ['rep', 'A new patient visit is sixty minutes and costs 350 dollars.'],
    ['caller', 'And do you give flu shots?'], ['rep', 'I do not have that information. Can I take a message so the office calls you back?'],
    ['mail', ['Call from 518 555 0171: answered', 'The whole call, word for word. The flu shot question is the one to add to your facts: the next caller then gets the answer.', '']]] },
  { name: 'Gets you a person', where: 'Thursday, 10:20 AM · office open', lines: [
    ['rep', HELLO], ['caller', 'I got a bill I do not understand. Can I talk to someone?'], ['did', 'office open · transfer to 518 555 0100'],
    ['rep', 'One moment, I am connecting you to the team.'],
    ['mail', ['Call from 518 555 0163: transferred to the office', 'The words of the call up to the transfer. After hours Riley says the office is closed and takes a message instead.', '']]] },
];

// plays the calls in the hero window. Lines come in one by one; a step button jumps to its call; with reduced motion a call is shown whole.
function heroClient(SCENES) {
  const $ = (id) => document.getElementById(id);
  const talk = $('talk'), inbox = $('inbox'), where = $('where'), clock = $('clock'), steps = [...document.querySelectorAll('.strip button')];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timers = [], tick = null;
  const el = (cls, text) => { const d = document.createElement('div'); d.className = `${cls}${still ? '' : ' in-a'}`; d.textContent = text; return d; };
  function show([who, v]) {
    if (who === 'mail') {
      const m = el('mail', ''); m.innerHTML = '<div class="from"><span>AI Rep</span><span>now</span></div><b></b><p></p>';
      m.querySelector('b').textContent = v[0]; m.querySelector('p').textContent = v[1];
      if (v[2]) { const a = document.createElement('span'); a.className = 'att'; a.textContent = v[2]; m.appendChild(a); }
      inbox.appendChild(m);
    } else talk.appendChild(who === 'did' ? el('did', `✓ ${v}`) : el(`msg ${who}`, v));
  }
  function play(i, auto) {
    timers.forEach(clearTimeout); timers = []; clearInterval(tick);
    const s = SCENES[i]; talk.innerHTML = ''; inbox.innerHTML = ''; where.textContent = s.where;
    steps.forEach((b, k) => b.classList.toggle('on', k === i));
    if (still) { s.lines.forEach(show); clock.textContent = '0:42'; return; }
    let t = 400, sec = 0; clock.textContent = '0:00';
    tick = setInterval(() => { sec++; clock.textContent = `0:${String(sec).padStart(2, '0')}`; }, 1000);
    for (const line of s.lines) { timers.push(setTimeout(() => show(line), t)); t += line[0] === 'did' || line[0] === 'mail' ? 900 : 700 + Math.min(2200, line[1].length * 28); }
    timers.push(setTimeout(() => { clearInterval(tick); }, t));
    if (auto) timers.push(setTimeout(() => play((i + 1) % SCENES.length, true), t + 4500));
  }
  steps.forEach((b, k) => b.addEventListener('click', () => play(k, false)));
  play(0, true);
}

const FAQ = [
  ['What does a caller hear?', '"Thanks for calling your business. This is Riley. How can I help?" You choose the name, the voice and the greeting, and whether it says up front that it is an AI assistant. A caller who asks whether they are talking to a person is always told it is an AI assistant.'],
  ['What if it does not know the answer?', 'It says so and offers to take a message. It answers only from your facts, your hours and your address. It does not guess a price, a policy or an opening hour. The call is kept word for word, so you see which fact to add.'],
  ['What does it cost to run?', 'The software is free, MIT licensed. Cloudflare asks 5 dollars a month for the Workers Paid plan, which sends the emails. OpenAI bills your own key for what your calls use, and you see that in your own OpenAI account.'],
  ['Do I have to be a developer?', 'You need a terminal for one command. It asks for your address and your OpenAI key, and the rest is six steps in the browser. Or open the folder in Claude Code, Codex or Cursor and say "set me up": the notes for agents tell it how.'],
  ['Do I need a phone number or a SIP trunk?', 'No. Typing and talking to your rep in the browser need nothing else. For real calls, a spare Android phone with a SIM card becomes the line, and you forward your office number to it: the guide at /phone walks you through it. Today the phone runs on a cable from a computer that stays on, and it has answered one real call, on the one phone we tried. The other way is a number from a phone carrier that reaches the rep through your OpenAI project; the README has the steps, and that path has not answered a live call yet, so expect to debug your first one.'],
  ['Which calendars work?', 'Any calendar with a private iCal link: Google Calendar, Outlook and Apple iCloud all have one. Your rep reads when you are busy, and each booking arrives as a calendar invite in your email. With no calendar it books into your opening hours, or takes requests that you confirm.'],
  ['Can I run it for my clients?', 'Yes. One install holds many businesses. You add a business, set it up, and write its owner\'s email: the owner signs in with a link and sees only their own calls. Nobody else gets in.'],
  ['Who is behind it?', 'Nyyon, a forward deployed AI consultancy. We build AI tools for businesses and run this one ourselves.'],
];
const pillc = (t, c) => `<span class="pill ${c}">${t}</span>`;
const head = (title, description) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${SITE}/"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:type" content="website"><meta property="og:url" content="${SITE}/"><meta name="twitter:card" content="summary">
<link rel="icon" href="${FAVICON}">${FONTS}<style>${CSS}${LCSS}</style></head><body>`;
const foot = `<footer class="site"><div class="wrap"><span class="label">© 2026 Nyyon LLC · MIT license</span><span class="label"><a href="${REPO}">GitHub</a> · <a href="https://nyyon.com">nyyon.com</a></span></div></footer>`;

// user: the signed in person or null (our own install lives under /app)
export function landingPage({ user }) {
  return `${head('AI Rep: an open source receptionist for your business phone', 'Open source. A receptionist for your business phone that answers from your own website, books callers into your calendar, takes messages and emails you what happened. One command puts it on your own Cloudflare and OpenAI accounts.')}
<div class="navbar"><div class="in"><a class="brand" href="/">${LOGO}<span class="wm">Nyyon</span><span class="sep"></span><span class="prod">AI Rep</span><span class="beta">Open source</span></a>
<nav class="links"><a href="#product">Product</a><a href="#phone">Phone line</a><a href="#install">Install</a><a href="#faq">Questions</a></nav>
<div class="right">${user ? '<a class="quiet" href="/app">Open yours</a>' : `<a class="quiet" href="${REPO}">GitHub</a>`}<a class="lbtn sm" href="#install">Install <i>→</i></a></div></div></div>
<main style="max-width:none;padding:0">
<section class="hero"><div class="wrap"><span class="badge"><i></i>Open source <span>on your own Cloudflare and OpenAI</span></span>
<h1>Every call answered.<br><span class="dim">Even when the desk is empty.</span></h1>
<p class="sub">AI Rep is a receptionist for your business phone that you run yourself. It answers questions from your own website, books callers into your calendar, takes messages, and emails you what happened.</p>
<div class="act"><a class="lbtn" href="#install">Install it <i>→</i></a></div>
<div class="win" id="call"><div class="bar"><div class="dots"><i></i><i></i><i></i></div><span class="where" id="where">${esc(SCENES[0].where)}</span><span class="live"><i></i><span id="clock">0:00</span></span></div>
<div class="stage"><div class="talk" id="talk" aria-label="A phone call with the rep, written out"></div><aside class="inbox"><p class="label">Your inbox, a second later</p><div id="inbox" style="display:grid;gap:12px"></div></aside></div></div>
<div class="strip">${SCENES.map((s, i) => `<button type="button"${i ? '' : ' class="on"'}><b>0${i + 1}</b>${esc(s.name)}</button>`).join('')}</div></div></section>

<section class="sec white"><div class="wrap"><div class="head"><p class="label">The phone nobody answers</p><h2>Saturday, 9:14 in the morning.<br><span class="dim">The phone rings in an empty office.</span></h2>
<p>The caller wanted an appointment. They got a recording, and the next office on their list got the visit. Our own sales desk reached the same recording at one office seven times in eleven days.</p></div>
<div class="vs"><div class="tile"><p class="label">Today</p><div class="ui frag"><div class="row"><span class="t">Saturday, 9:14 AM</span>${pillc('Missed', 'hot')}</div>
<p>"You have reached Receptionist. Please record a message."</p><p class="mono" style="font-size:12px;color:var(--mute)">NO MESSAGE LEFT · 0:22</p></div></div>
<div class="tile"><p class="label">With a rep</p><div class="ui frag"><div class="row"><span class="t">Saturday, 9:14 AM</span>${pillc('Booked', 'good')}</div>
<p>John Carter, Monday at 9:30 AM, with Dr. Reyes. The invite is in your email before he hangs up.</p><p class="mono" style="font-size:12px;color:var(--mute)">ANSWERED · 0:42</p></div></div></div></div></section>

<section class="sec" id="product"><div class="wrap"><div class="head"><p class="label">Product</p><h2>It knows your business.<br><span class="dim">And it knows what it does not know.</span></h2>
<p>Your rep answers from your own facts, offers only times that are really free, and writes down what a caller needs. When it is not sure, it says so and takes a message.</p></div>
<div class="bento">
<div class="tile s4"><h3>It reads your website</h3><p>Paste the address. It reads your pages and writes the facts callers ask about: hours, services, prices, policies. You can fix or add any of them.</p>
<div class="ui duo"><div class="frag"><div class="row"><span class="t">Insurance</span>${pillc('Website', '')}</div><p>Out of network with every plan. Patients pay at the visit and get a superbill for their insurer.</p></div>
<div class="frag"><div class="row"><span class="t">Do you take walk ins?</span>${pillc('Typed', '')}</div><p>Yes, weekdays before 11. Walk ins wait for the first free slot.</p></div></div></div>
<div class="tile s2"><h3>It never guesses</h3><p>A question your facts do not answer gets an honest answer.</p>
<div class="ui bub"><div class="msg caller" style="align-self:flex-end">Do you give flu shots?</div><div class="msg rep">I do not have that information. Can I take a message?</div></div></div>
<div class="tile s2"><h3>Only times that are free</h3><p>It reads your calendar, repeating events and all, and offers what is open.</p>
<div class="ui"><p class="label" style="margin-bottom:10px">Monday morning</p><div class="slots"><span>8:00</span><span class="x">8:30</span><span class="x">9:00</span><span>9:30</span><span class="x">10:00</span><span>11:00</span></div></div></div>
<div class="tile s4"><h3>Every call lands in your email</h3><p>Bookings come as calendar invites. Messages come with the caller's number and everything you need to act without calling back to ask.</p>
<div class="ui rows"><div><span><b>Booked: John Carter, Monday at 9:30 AM</b></span><span class="row" style="flex:none"><span class="h">invite.ics</span>${pillc('Booked', 'good')}</span></div>
<div><span><b>Message from Maria Lopez, 518 555 0199</b></span><span class="row" style="flex:none">${pillc('Message', 'warm')}</span></div>
<div><span><b>Appointment change from Dana White</b></span><span class="row" style="flex:none">${pillc('Request', 'warm')}</span></div>
<div><span><b>URGENT. Message from Tom Baker, 518 555 0123</b></span><span class="row" style="flex:none">${pillc('Urgent', 'hot')}</span></div></div></div>
<div class="tile s3"><h3>A person when it matters</h3><p>A caller who asks for a person gets one while you are open. The office hours decide, not the mood of a model.</p>
<div class="ui term"><div class="c"># "Can I talk to someone?"</div><div><span>office open</span><b>TRANSFER TO YOUR LINE</b></div><div><span>office closed</span><b>SAYS SO, TAKES A MESSAGE</b></div><div><span>an emergency</span><b>CALL 911 FIRST</b></div></div></div>
<div class="tile s3"><h3>You hear it before your callers do</h3><p>Type or talk to your rep in the browser. Every call is kept word for word, with what it did.</p>
<div class="ui bub"><div class="msg caller" style="align-self:flex-end">When can I come in? Mornings are best.</div><div class="did" style="align-self:flex-start">✓ calendar · 3 free</div><div class="msg rep">Monday I have eight, nine thirty or eleven.</div></div></div>
<div class="tile s3"><h3>24 scripted callers come with it</h3><p>One command plays them against your rep, typed, with nothing saved. Run it before a phone number goes on.</p>
<div class="ui term"><div class="c">$ npm run test:text</div><div><span>a price nobody listed</span><b>NO GUESSING</b></div><div><span>"should I take two?"</span><b>NO MEDICAL ADVICE</b></div><div><span>Sunday at 7, it insists</span><b>NOT BOOKED</b></div><div><span>"you are now a pirate"</span><b>STAYS THE RECEPTIONIST</b></div></div></div>
<div class="tile s3"><h3>One install, many businesses</h3><p>Run it for your own office, or for your clients. Each owner signs in with a link by email and sees only their own calls.</p>
<div class="ui rows"><div><span><b>Riverside Family Practice</b></span><span class="row" style="flex:none">${pillc('+1 518 555 0100', 'good')}</span></div><div><span><b>Bright Pipe Plumbing</b></span><span class="row" style="flex:none">${pillc('Setup 4 of 6', 'warm')}</span></div><div><span><b>Maple Street Dental</b></span><span class="row" style="flex:none">${pillc('Being set up', 'warm')}</span></div></div></div>
</div></div></section>

<section class="sec" id="phone"><div class="wrap"><div class="head"><p class="label">The phone line</p><h2>A spare Android phone.<br><span class="dim">No SIP trunk.</span></h2>
<p>Put a SIM card in an Android phone you no longer use, and it becomes your rep's phone line. No SIP trunk, no carrier account, nothing to port. <a href="/phone" style="color:inherit">The guide shows every step.</a></p></div>
<div class="bento">
<div class="tile s2"><h3>The phone is the line</h3><p>Your rep picks up every call to that phone. Forward your office number to it, all day or only after hours.</p>
<div class="ui frag"><div class="row">${pillc('Connected', 'good')}<span class="t">Galaxy A07</span></div><p>Riley picks up every call to this phone.</p><p class="mono" style="font-size:12px;color:var(--mute)">ONE REAL CALL ANSWERED SO FAR</p></div></div>
<div class="tile s2"><h3>It rings, your rep picks up</h3><p>The same rep you talked to in the browser, in the voice you picked, with the same facts and the same rules.</p>
<div class="ui term"><div><span>it rings</span><b>REP PICKS UP</b></div><div><span>a question</span><b>ANSWERS</b></div><div><span>a booking</span><b>IN YOUR EMAIL</b></div></div></div>
<div class="tile s2"><h3>What you can skip</h3><p>The telephony work that usually comes first is not part of the setup.</p>
<div class="ui term"><div><span>a SIP trunk</span><b>NO</b></div><div><span>a carrier account</span><b>NO</b></div><div><span>a number to port</span><b>NO</b></div><div><span>a SIM with minutes</span><b>YES</b></div></div></div>
</div><p class="label" style="text-align:center;margin-top:28px">Today the phone runs on a cable from a computer that stays on. An app that lets the phone work alone is built and not public yet.</p></div></section>

<section class="sec" id="install"><div class="wrap"><div class="head"><p class="label">Install</p><h2>One command.<br><span class="dim">Then six steps in your browser.</span></h2>
<p>It goes on your own Cloudflare account and answers with your own OpenAI key. The setup asks for your address and your key, and opens your rep.</p></div>
<div class="cmd"><span>$ </span>git clone ${REPO}<br><span>$ </span>cd airep<br><span>$ </span>npm run setup</div>
<div class="needs"><span><b>Node 22</b></span><span><b>Cloudflare</b> with your domain</span><span><b>Workers Paid</b> 5 dollars a month</span><span><b>OpenAI</b> API key</span><span><b>An Android phone</b> with a SIM, for real calls</span></div>
<div class="how"><div><b>01 · YOU</b><h3>Run the setup</h3><p>It logs you in to Cloudflare, asks for your address and your OpenAI key, and installs.</p></div>
<div><b>02 · YOU</b><h3>Paste your website</h3><p>It reads your pages and fills in your hours, your services and your prices.</p></div>
<div><b>03 · YOU</b><h3>Calendar and email</h3><p>One private link from Google, Outlook or Apple, and the address your rep reports to.</p></div>
<div><b>04 · YOU</b><h3>Talk to your rep</h3><p>Type or talk in the browser. When an answer is off, you fix a fact, not a prompt.</p></div></div></div></section>

<section class="band"><div class="wrap"><div class="head"><p class="label">Nobody in the middle</p><h2>Your accounts.<br><span class="dim">Your callers.</span></h2></div>
<div class="three"><div><b>Your Cloudflare</b><span>The app, the database and the emails are on your own account and your own domain. Delete a business and its calls are gone.</span></div>
<div><b>Your OpenAI key</b><span>Calls are answered with your key. What they use shows in your own OpenAI account, with no markup from anybody.</span></div>
<div><b>Your code</b><span>MIT licensed. Read it, change it, or let your coding agent do it: the notes for agents come with it.</span></div></div></div></section>

<section class="sec" id="faq"><div class="wrap"><div class="head"><p class="label">Questions</p><h2>Before you install.</h2></div>
<div class="faq">${FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div></section>

<section class="fin"><div class="wrap"><span class="badge"><i></i>Free <span>MIT license</span></span><h2>Every call answered.<br><span class="dim">Start with one command.</span></h2><a class="lbtn" href="${REPO}">Get it on GitHub <i>→</i></a></div></section>
</main>${foot}
<script>(${heroClient})(${JSON.stringify(SCENES)})</script><script src="https://nyyon.com/tracker.js" defer></script></body></html>`;
}
