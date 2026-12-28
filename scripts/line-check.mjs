#!/usr/bin/env node
// Checks the phone line's own way in (the header x-airep-line), with no model and no phone: what a line code opens, and what it does not.
//   npm run check:line                                  against your install (deploy.json, .key)
//   npm run check:line -- --url http://localhost:8833   against npm run dev
// It uses the two demo businesses of the text suite (run npm run test:text once first) and leaves demo-clinic without a line code.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const i = process.argv.indexOf('--url');
const base = String((i > 0 && process.argv[i + 1]) || (existsSync('deploy.json') && JSON.parse(readFileSync('deploy.json', 'utf8')).vars.BASE_URL) || '').replace(/\/$/, '');
const local = /\/\/(localhost|127\.0\.0\.1)/.test(base);
const key = process.env.AIREP_KEY || (local ? (/^KEY=(.+)$/m.exec(readFileSync('.dev.vars', 'utf8')) || [])[1] : JSON.parse(readFileSync('.key', 'utf8')).KEY);
const req = async (method, path, headers, body) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const op = { 'x-airep-key': key }, A = '/api/b/demo-clinic', B = '/api/b/demo-plumber';

const made = await req('POST', `${A}/line/code`, op, '{}');
assert.equal(made.status, 200, 'the operator makes a code (is demo-clinic there? run npm run test:text once)');
const [doors, secret] = made.body.code.split('#');
assert.ok(doors.endsWith(A) && secret.length >= 32, 'the code is the address of the doors, then # and a secret');
const line = { 'x-airep-line': secret };

const hello = await req('POST', `${A}/line/hello`, line, JSON.stringify({ device: 'Check Phone <1>', android: '16', mode: 'practice' }));
assert.equal(hello.status, 200); assert.ok(hello.body.greeting && hello.body.id === 'demo-clinic', 'hello answers with the greeting');
const state = await req('GET', `${A}/line`, op);
assert.deepEqual([state.body.connected, state.body.device, state.body.mode], [true, 'Check Phone 1', 'practice'], 'Setup sees the phone, with its name cleaned');
assert.equal((await req('POST', `${A}/voice/session?dry=1`, line, 'not an offer')).status, 400, 'the voice door is open to it (and refuses what is not an offer, before any model)');
assert.equal((await req('POST', `${A}/voice/tool`, line, '{"call_id":"none"}')).status, 404, 'a call it did not start is not its call');

for (const [what, r] of [
  ['a wrong code', await req('POST', `${A}/line/hello`, { 'x-airep-line': 'f'.repeat(64) }, '{}')],
  ['the typed door', await req('POST', `${A}/chat`, line, '{"text":"hi","dry":true}')],
  ['the trail', await req('GET', `${A}/trail?call=test`, line)],
  ['making a code', await req('POST', `${A}/line/code`, line, '{}')],
  ['choosing the voice', await req('POST', `${A}/voice`, line, '{"voice":"marin"}')],
  ['writing a business', await req('PUT', A, line, '{}')],
]) assert.equal(r.status, 401, `a line code does not open ${what}`);

// the code decides the business, not the address it is sent to: a moved phone keeps calling the doors it knows
assert.equal((await req('POST', `${B}/line/hello`, line, '{}')).body.id, 'demo-clinic', 'sent to another business\'s doors, a code still answers for its own');
const list = await req('POST', `${A}/line/list`, line, '{}');
assert.ok(list.body.here === 'demo-clinic' && list.body.businesses.some((x) => x.id === 'demo-plumber'), 'the phone sees the businesses it can answer for');
assert.equal((await req('POST', `${A}/line/move`, line, '{"to":"no-such-business"}')).status, 404);
assert.equal((await req('POST', `${A}/line/move`, line, '{"to":"demo-plumber"}')).body.id, 'demo-plumber', 'the phone moves itself to another business');
assert.deepEqual([(await req('GET', `${A}/line`, op)).body.code, (await req('GET', `${B}/line`, op)).body.connected], [false, true], 'Setup sees it there, and no longer here');
assert.equal((await req('POST', `${A}/line/hello`, line, '{}')).body.id, 'demo-plumber');
assert.equal((await req('POST', `${A}/line/code`, op, '{"from":"demo-plumber"}')).body.moved, true, 'the operator moves it back from the laptop');
assert.equal((await req('POST', `${A}/line/code`, op, '{"from":"demo-plumber"}')).status, 404, 'and there is nothing left there to move');
assert.equal((await req('POST', `${A}/line/hello`, line, '{}')).body.id, 'demo-clinic');
assert.equal((await req('POST', `${A}/line/bye`, line, '{}')).body.ok, true, 'the phone disconnects itself');
assert.equal((await req('POST', `${A}/line/hello`, line, '{}')).status, 401, 'and its code opens nothing after that');
const again = (await req('POST', `${A}/line/code`, op, '{}')).body.code.split('#')[1]; // and the laptop's way: the operator turns a code off
assert.equal((await req('POST', `${A}/line/hello`, { 'x-airep-line': again }, '{}')).status, 200);
assert.equal((await req('POST', `${A}/line/code`, op, '{"off":true}')).body.off, true);
assert.equal((await req('POST', `${A}/line/hello`, { 'x-airep-line': again }, '{}')).status, 401, 'a code that was turned off opens nothing');
assert.equal((await req('GET', `${A}/line`, op)).body.code, false);
console.log('check: the phone line code ok');
