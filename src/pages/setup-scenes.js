// What the machine on the right of each Setup step acts out (src/lib/stage.js plays it): the same buttons and words as
// the real step, on a computer, and for the phone line on the computer and then on the phone.
// A scene is a list of moves. Change a step's buttons or words in setup.js and change them here too.
// A caption is plain text. Everything else is HTML: whatever comes from the business goes through esc first.
import { mini } from '../lib/stage.js';
import { esc } from '../lib/ui.js';

const { page, field, btn, ok, fact, say, check, ask, square } = mini;
const line = (k, text) => `<div class="in" data-k="${k}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${text}</div>`;
const top = (text) => `<p class="l" style="margin-top:0">${text}</p>`;

export const scenes = (biz, { operator = true, host = 'your AI Rep' } = {}) => {
  const rep = biz.rep_name || 'your rep', repH = esc(rep), name = 'Riverside Family Practice';
  const hello = say('rep', `Thanks for calling. This is ${repH}. How can I help?`), hours = say('me', 'What are your hours?'), open = say('rep', 'Monday to Friday, 8 to 5.'), asked = say('me', 'Can I come in Monday morning?'), offer = say('rep', 'I have 9:30 or 11. Which one works for you?');
  const squareScreen = `<h5 style="text-align:center">Connect a phone</h5>${square()}<p style="text-align:center;margin:0"><span class="pill"><i></i>Waiting for the phone</span></p>`;
  const free = 'Connected. Next free times your rep would offer: <b>Mon 9:30 AM · Mon 11:00 AM · Tue 2:00 PM</b>.';
  // the last moves of every calendar that is connected by a link: back at AI Rep, paste, Connect, Connected
  const pasted = (label, button = 'Connect') => [
    ['url', host],
    ['show', page('Connect your calendar', field('u', label, '', 'https://...') + btn('con', button)), 'Come back here and paste it'],
    ['type', 'u', 'https://.../calendar.ics', 'Paste the link'],
    ['click', 'con', `Press ${button}`],
    ['add', ok(free), 'Connected: these are the times your rep would offer'],
    ['wait', 2600],
  ];
  return {
    website: [
      ['show', page('Start with your website', field('site', 'Type the address of your website', '', 'yourbusiness.com') + btn('read', 'Read my website')), 'Type the address of your website', 'pc'],
      ['type', 'site', 'riversidefamilypractice.com', 'Type the address of your website'],
      ['click', 'read', 'Press Read my website'],
      ['put', 'read', 'Reading your website. About half a minute.'],
      ['say', 'It reads for about half a minute'],
      ['show', page('Start with your website', ok('Your rep learned <b>14 facts</b> from your website.') + fact('Hours', 'Monday to Friday, 8 AM to 5 PM.') + fact('New patients', 'Accepting new patients.') + fact('Parking', 'Free, behind the building.') + btn('go', 'They look right, continue')), 'The facts it learned show up. Check that they are yours.'],
      ['wait', 2200],
      ['click', 'go', 'Press They look right, continue'],
    ],
    business: [
      ['show', page('Your business', field('name', 'Type the name callers hear', '', 'Your business') + field('phone', 'Type the office phone', '', '+1 518 555 0142') + '<p class="l">Tick the days you are open</p>' + check('mon', 'Monday') + check('tue', 'Tuesday') + btn('go', 'Continue')), 'Fill in the basics your rep says on every call', 'pc'],
      ['type', 'name', name, 'Type the name callers hear'],
      ['type', 'phone', '+1 518 555 0142', 'Type the office phone'],
      ['click', 'mon', 'Tick the days you are open'], ['on', 'mon', 'on'],
      ['click', 'tue'], ['on', 'tue', 'on'],
      ['say', 'The page ticks each line by itself'],
      ['click', 'go', 'Press Continue'],
    ],
    calendar: [
      ['url', host],
      ['show', page('Connect your calendar', field('g', 'Write the Google address of your calendar', '', 'you@gmail.com') + btn('open', 'Open this calendar\'s settings in Google', true)), 'Write the Google address of your calendar', 'pc'],
      ['type', 'g', 'you@gmail.com', 'Write the Google address of your calendar'],
      ['click', 'open', 'Press Open this calendar\'s settings in Google'],
      ['url', 'calendar.google.com'],
      ['show', `${top('Google Calendar · Settings for my calendars')}<h5>Access permissions for events</h5>${check('pub', 'Make available to public')}<div class="in" data-k="sel" style="margin-top:10px">See all event details &#9662;</div>`, 'Google opens on Access permissions for events'],
      ['click', 'pub', 'Tick Make available to public'],
      ['add', ask('Warning', 'Making your calendar public will make all events visible to the world.', [['Cancel'], ['OK', 'yes']]), 'Google warns you. Press OK.'],
      ['click', 'yes'], ['drop', '.dlg'], ['on', 'pub', 'on'],
      ['click', 'sel', 'Choose See only free/busy (hide details)'],
      ['put', 'sel', 'See only free/busy (hide details) &#9662;'],
      ['say', 'People then see busy or free, never what for'],
      ['url', host],
      ['show', page('Connect your calendar', field('g', 'The Google address of your calendar', 'you@gmail.com') + btn('con', 'Connect my Google calendar')), 'Come back here and press Connect my Google calendar'],
      ['click', 'con'],
      ['add', ok(free), 'Connected: these are the times your rep would offer'],
      ['wait', 2600],
    ],
    secret: [
      ['url', 'calendar.google.com'],
      ['show', `${top('Google Calendar · Settings for my calendars')}<h5>Integrate calendar</h5><p class="l">Secret address in iCal format</p>${line('s', '•••••••••••••••••••••••••••••••')}${btn('copy', 'Copy', true)}`, 'In Google Calendar: Settings, your calendar, Integrate calendar', 'pc'],
      ['click', 'copy', 'Under Secret address in iCal format, press the copy button'],
      ...pasted('Secret address in iCal format', 'Connect with the secret address'),
    ],
    outlook: [
      ['url', 'outlook.office.com'],
      ['show', `${top('Outlook · Settings · Calendar')}<h5>Shared calendars</h5><p class="l">Publish a calendar</p>${line('cal', 'Calendar &#9662;')}<div style="height:6px"></div>${line('perm', 'Select permissions &#9662;')}${btn('pub', 'Publish')}`, 'In Outlook on the web: Settings, Calendar, Shared calendars', 'pc'],
      ['click', 'perm', 'Choose Can view when I\'m busy'], ['put', 'perm', 'Can view when I&#39;m busy &#9662;'],
      ['click', 'pub', 'Press Publish'],
      ['add', `<p class="l">ICS</p>${line('ics', 'https://outlook.office365.com/owa/calendar/…/calendar.ics')}`, 'An ICS link appears. Copy it.'],
      ['click', 'ics'], ['wait', 500],
      ...pasted('Paste the ICS link here'),
    ],
    icloud: [
      ['url', 'icloud.com/calendar'],
      ['show', `${top('icloud.com/calendar')}<h5>Calendars</h5><div class="ck on"><i></i>Home</div><div class="ck on"><i></i>Work <span class="b g" data-k="share" style="margin:0 0 0 auto;padding:3px 8px">Share</span></div>`, 'Open icloud.com/calendar on a computer', 'pc'],
      ['click', 'share', 'Click the share button beside your calendar\'s name'],
      ['add', `<div style="margin-top:8px">${check('public', 'Public Calendar')}</div>`, 'Turn on Public Calendar'],
      ['click', 'public'], ['on', 'public', 'on'],
      ['add', `${line('link', 'webcal://p01-caldav.icloud.com/published/2/…')}${btn('copy', 'Copy', true)}`, 'A link appears. Press Copy.'],
      ['click', 'copy'],
      ...pasted('Paste the link here'),
    ],
    other: [
      ['url', 'your calendar'],
      ['show', `${top('Your calendar · Sharing')}<h5>Subscribe to this calendar</h5><p class="l">iCal link</p>${line('link', 'https://…/calendar.ics')}${btn('copy', 'Copy', true)}`, 'In your calendar, find its iCal link under sharing or publishing', 'pc'],
      ['click', 'copy', 'Copy the link. It usually ends in .ics.'],
      ...pasted('Paste the iCal link here'),
    ],
    nocal: [
      ['show', page('Connect your calendar', `<p class="ld">No calendar to connect? Pick one:</p>${btn('hours', 'Book into my opening hours', true)}${btn('ask', 'Do not book: take requests, I confirm', true)}`), 'With no calendar, pick how your rep handles appointments', 'pc'],
      ['click', 'hours', 'Press Book into my opening hours'],
      ['add', ok('Your rep books into your opening hours. Next free times it would offer: <b>Mon 9:00 AM · Tue 9:00 AM</b>.'), 'Your rep offers the free times inside your opening hours'],
      ['wait', 2600],
    ],
    email: [
      ['url', host],
      ['show', page('Where should your rep report?', field('em', 'Type the email address your rep reports to', '', 'you@yourbusiness.com') + btn('send', operator ? 'Send a test email' : 'Save')), 'Type the address your rep reports to', 'pc'],
      ['type', 'em', 'you@yourbusiness.com', 'Type the address your rep reports to'],
      ['click', 'send', operator ? 'Press Send a test email' : 'Press Save'],
      ['url', 'your inbox'],
      ['show', `${top('Your inbox')}<div class="mail" data-k="m"><b>Test: your AI Rep reports here</b>From AI Rep · just now</div>`, 'Look in that inbox. The email is there.'],
      ['click', 'm'], ['wait', 700],
      ['url', host],
      ['show', page('Where should your rep report?', ok('The email was sent to you@yourbusiness.com.') + btn('go', operator ? 'It arrived, continue' : 'Continue')), 'Back here, press continue'],
      ['click', 'go'],
    ],
    meet: [
      ['show', page(`Meet ${repH}`, `${btn('talk', `Talk to ${repH}`)}<div data-k="chat"></div>`), `Press Talk to ${rep}`, 'pc'],
      ['click', 'talk'],
      ['add', ask('Use your microphone?', 'This page wants to use your microphone.', [['Block'], ['Allow', 'yes']]), 'The browser asks once. Press Allow.'],
      ['click', 'yes'], ['drop', '.dlg'],
      ['put', 'chat', hello], ['say', `${rep} answers out loud`],
      ['put', 'chat', hello + hours], ['say', 'Ask what a caller would ask'],
      ['put', 'chat', hello + hours + open], ['wait', 1200],
      ['put', 'chat', hours + open + asked], ['say', 'Ask to come in Monday morning'],
      ['put', 'chat', open + asked + offer], ['wait', 1200],
      ['add', ok('Looked up your calendar and offered 2 free times.'), 'What it looked up or booked shows under the call'],
      ['wait', 2600],
    ],
    rep: [
      ['show', page('Your rep', field('n', 'Type your rep\'s name', '', 'Riley') + field('g', 'Type the greeting', '', 'Leave empty for the standard one') + btn('save', 'Save')), 'Give your rep its name', 'pc'],
      ['type', 'n', 'Dana', 'Type your rep\'s name'],
      ['type', 'g', 'Riverside Family Practice, Dana speaking.', 'Type the first thing a caller hears'],
      ['click', 'save', 'Press Save'],
      ['show', page('Meet Dana', `${btn('talk', 'Talk to Dana')}${say('rep', 'Riverside Family Practice, Dana speaking.')}`), 'Callers hear the new greeting from the next call on'],
      ['wait', 2600],
    ],
    phone: [
      ['show', page(`Give ${repH} a phone line`, btn('con', 'Connect a phone')), 'On the computer, press Connect a phone', 'pc'],
      ['click', 'con'],
      ['show', squareScreen, 'A square code fills the page', 'pc'],
      ['wait', 1500],
      ['show', `${top('NYYON · Phone Line')}<h5>The line is on</h5><p class="ld">Connect it to AI Rep, to Envoy, or to both.</p>${btn('rep', 'Connect AI Rep')}${btn('env', 'Connect Envoy', true)}`, 'On the phone, open the Phone Line app', 'ph'],
      ['click', 'rep', 'Tap Connect AI Rep'],
      ['show', `<div class="cam">${square()}</div>`, 'Point the phone at the square'],
      ['wait', 1800],
      ['show', '<div class="spin"></div><p class="big">Connecting</p>', 'The phone checks the code'],
      ['wait', 1300],
      ['show', `<div class="tick">&#10003;</div><p class="big">Connected to AI Rep</p><p class="ld">Calls to this phone are answered by your business.</p>${btn('done', 'Done')}`, 'The phone says Connected'],
      ['wait', 1800],
      ['show', `<h5 style="text-align:center">Connect a phone</h5>${ok(`<b>Samsung Galaxy A07</b> is connected. ${repH} picks up every call to it.`)}${btn('d', 'Done')}`, 'The computer says Connected too', 'pc'],
      ['wait', 2600],
    ],
    openai: [
      ['url', 'platform.openai.com'],
      ['show', `${top('platform.openai.com')}<h5>API keys</h5>${btn('new', 'Create new secret key')}`, 'At OpenAI, open API keys', 'pc'],
      ['click', 'new', 'Press Create new secret key'],
      ['add', '<div class="in">sk-••••••••••••••4kQa</div>', 'Copy the key it shows'], ['wait', 1500],
      ['url', host],
      ['show', page('OpenAI', field('key', 'Paste the new key here', '', 'sk-...') + btn('go', 'Try it and save')), 'Back here, paste it'],
      ['type', 'key', '••••••••••••••••', 'Paste the new key'],
      ['click', 'go', 'Press Try it and save'],
      ['add', ok('Saved. The new key works.'), 'Every call uses it from now on'], ['wait', 2600],
    ],
    request: [
      ['url', host],
      ['show', page(`Give ${repH} a phone line`, btn('ask', 'Request my phone line')), 'Press Request my phone line', 'pc'],
      ['click', 'ask'],
      ['add', ok('Requested. Your number is being set up.'), 'We set the number up'],
      ['wait', 1200],
      ['url', 'your inbox'],
      ['show', `${top('Your inbox')}<div class="mail" data-k="m"><b>Your phone line answers</b>From AI Rep · just now</div>`, 'You get an email when the number answers'],
      ['click', 'm'], ['wait', 700],
      ['url', host],
      ['show', page(`Give ${repH} a phone line`, ok('Live on <b>+1 518 555 0142</b>. Forward your office line to this number.')), 'Forward your office line to it'],
      ['wait', 2600],
    ],
  };
};
