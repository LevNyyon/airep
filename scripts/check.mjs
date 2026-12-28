// The one offline check: the calendar reader and the slot maker, the parts with real logic and no model in them.
//   npm run check
import assert from 'node:assert/strict';
import { busyFromIcs, invite } from '../src/lib/ics.js';
import { freeSlots } from '../src/lib/slots.js';
import { toUtc, parts, isOpen } from '../src/lib/time.js';

const tz = 'America/New_York';
const at = (local) => toUtc(local, tz).getTime();
assert.equal(new Date(at('2026-12-29T09:00')).toISOString(), '2026-12-29T14:00:00.000Z'); // winter, UTC-5
assert.equal(new Date(at('2026-07-01T09:00')).toISOString(), '2026-07-01T13:00:00.000Z'); // summer, UTC-4
assert.deepEqual(parts(new Date('2026-12-29T14:00:00Z'), tz), { date: '2026-12-29', time: '09:00', dow: 'tue' });

const feed = ['BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'UID:a', 'DTSTART;TZID=America/New_York:20261229T093000', 'DTEND;TZID=America/New_York:20261229T103000', 'END:VEVENT', // Tue 9:30 to 10:30
  'BEGIN:VEVENT', 'UID:b', 'DTSTART:20261229T160000Z', 'DTEND:20261229T170000Z', 'END:VEVENT', // Tue 11:00 to 12:00 New York
  'BEGIN:VEVENT', 'UID:c', 'DTSTART;TZID=America/New_York:20240102T140000', 'DURATION:PT1H', 'RRULE:FREQ=WEEKLY;BYDAY=TU,TH', 'EXDATE;TZID=America/New_York:20261231T140000', 'END:VEVENT', // every Tue and Thu 14:00 since 2024, not Dec 31
  'BEGIN:VEVENT', 'UID:d', 'DTSTART;TZID=America/New_York:20261229T150000', 'DTEND;TZID=America/New_York:20261229T160000', 'TRANSP:TRANSPARENT', 'END:VEVENT', // free: does not block
  'BEGIN:VEVENT', 'UID:e', 'DTSTART;VALUE=DATE:20261230', 'DTEND;VALUE=DATE:20261231', 'END:VEVENT', // all of Wednesday
  'BEGIN:VEVENT', 'UID:f', 'DTSTART;TZID=America/New_York:20261201T080000', 'DURATION:PT30M', 'RRULE:FREQ=DAILY;COUNT=3', 'END:VEVENT', // ended Dec 3
  'END:VCALENDAR'].join('\r\n');
const busy = busyFromIcs(feed, at('2026-12-28T00:00'), at('2027-01-02T00:00'), tz);
const hours = { mon: ['09:00', '17:00'], tue: ['09:00', '17:00'], wed: ['09:00', '17:00'], thu: ['09:00', '17:00'], fri: ['09:00', '17:00'] };
const day = (date, part) => freeSlots({ hours, tz, slotMin: 30, busy, date, part, now: at('2026-12-28T10:00') }).map((s) => s.slice(11));
assert.deepEqual(day('2026-12-29', 'morning'), ['09:00', '10:30']); // 9:30 to 10:30 and 11:00 to 12:00 are taken
assert.ok(!day('2026-12-29', 'afternoon').includes('14:00') && !day('2026-12-29', 'afternoon').includes('14:30')); // the weekly one
assert.ok(day('2026-12-29', 'afternoon').includes('15:00')); // the "free" event does not block
assert.deepEqual(day('2026-12-30', 'any'), []); // all day event
assert.ok(day('2026-12-31', 'afternoon').includes('14:00')); // the excluded date
assert.deepEqual(day('2027-01-02', 'any'), []); // Saturday, closed
assert.ok(!freeSlots({ hours, tz, busy: [], date: '2026-12-28', now: at('2026-12-28T10:00') }).includes('2026-12-28T11:30')); // two hours notice
assert.ok(isOpen(hours, tz, new Date(at('2026-12-28T10:00'))) && !isOpen(hours, tz, new Date(at('2026-12-27T10:00'))));
assert.match(invite({ uid: 'x', start: at('2026-12-29T09:00'), end: at('2026-12-29T09:30'), title: 'John Carter', about: 'a, b', organizer: { name: 'AI Rep', email: 'team@nyyon.com' }, to: 'o@example.com' }), /DTSTART:20261229T140000Z/);
console.log('check: calendar reader, slots and time zones ok');

// ---- connected actions: the answer of an owner's assistant is read, checked and filled in
{
  const { parseSpec, fillRequest, safeUrl } = await import('../src/lib/connect.js');
  const answer = 'Here you go:\n```json\n' + JSON.stringify({ actions: [{ name: 'Save Lead', title: 'Save a lead', system: 'Notion', when: 'When a caller leaves a message.',
    fields: { name: { description: 'Name', required: true }, amount: { type: 'number' } },
    request: { method: 'post', url: 'https://api.notion.com/v1/pages?x={{name}}', headers: { Authorization: 'Bearer {{secret}}' }, body: { props: { Name: '{{name}}', Amount: '{{amount}}', Note: 'From {{name}}' } } }, returns: { id: 'id' }, setup: 'Create an integration.' }] }) + '\n```\nAny questions?';
  const r = parseSpec(answer, { taken: ['take_message'] });
  assert.ok(r.actions && r.actions[0].name === 'save_lead' && r.actions[0].spec.request.method === 'POST', 'reads an action out of an answer with words around it');
  const q = fillRequest(r.actions[0].spec.request, { name: 'Ann & Bo', amount: 5, secret: 'k' });
  assert.equal(q.url, 'https://api.notion.com/v1/pages?x=Ann%20%26%20Bo'); assert.equal(q.headers.Authorization, 'Bearer k');
  assert.deepEqual(q.body.props, { Name: 'Ann & Bo', Amount: 5, Note: 'From Ann & Bo' }, 'a placeholder alone keeps its type');
  assert.ok(parseSpec(answer, { taken: ['save_lead'] }).error, 'a name that is taken is refused');
  assert.ok(parseSpec('{"name":"x_y_z","request":{"url":"http://10.0.0.1/a"}}').error && parseSpec('{"name":"abc","request":{"url":"https://a.com/{{nope}}"}}').error, 'a private address and an unknown placeholder are refused');
  assert.ok(!safeUrl('https://localhost/x') && !safeUrl('https://192.168.1.1/x') && safeUrl('https://hooks.zapier.com/x'), 'only public https');
  console.log('check: connected actions ok');
}

{ // QR codes: these two were read back by a real QR reader (macOS) when they were written; the fingerprints keep them so
  const { qr, qrSvg } = await import('../src/lib/qr.js'); const { createHash } = await import('node:crypto');
  const print = (t) => { const m = qr(t); return `${m.length} ${createHash('sha256').update(m.map((r) => r.join('')).join('\n')).digest('hex').slice(0, 16)}`; };
  assert.equal(print('HELLO'), '21 d51e6b3d78d8b096');
  assert.equal(print(`https://rep.example.com/phone/link#${encodeURIComponent(`https://rep.example.com/api/b/a1b2c3d4e5f6#${'0123456789abcdef'.repeat(4)}`)}`), '49 cf2a02eacb61481a');
  assert.throws(() => qr('x'.repeat(272)), 'a text that does not fit says so'); assert.ok(qrSvg('HELLO').startsWith('<svg'));
  console.log('check: QR codes ok');
}
