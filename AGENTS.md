# AI Rep: notes for agents

A receptionist that answers a business's phone: it answers from the business's own facts, books into its calendar, takes messages and
hands over to a person. It runs on the owner's own Cloudflare account (one Worker, D1, one Durable Object per phone call) and their own
OpenAI key. No build step, one dependency (wrangler). Keep it small.

**If the person says "set me up"**
1. Node 22 or newer. `npm run setup` installs the rest.
2. Tell them what it needs before you start: their domain on their Cloudflare account, the Workers Paid plan (5 dollars a month, for the
   emails), and an OpenAI API key that can use the models in `wrangler.json` (`LIVE_MODEL`, `BRAIN_MODEL`).
3. Ask them one thing: the address they want, like `rep.theircompany.com`. Then `npm run setup -- --domain <address>`. With several
   Cloudflare accounts it lists them: ask, then add `--account <id>`. It opens a Cloudflare login in their browser when needed, and says so
   when something is theirs to do (adding the domain): then run it again, it goes on where it stopped.
4. **The OpenAI key is theirs to type.** Never ask for it in the chat, never print `.key`. Run by you, the installer skips the key: tell them
   to run `npm run setup -- --openai` in their own terminal, where the key is not shown as they paste it.
5. The app opens in their browser: paste the website, check the business, connect the calendar and the email, talk to the rep.
6. Then `npm run test:text`: 21 scripted callers against two demo businesses, in practice mode. Show them what failed, if anything.

| Page | What |
|---|---|
| `/start` | Login with the install key (`npm run setup -- --login` opens it with the key after the #). That person is the operator and sees every business |
| `/signin` | A business's owner (named by the operator in Setup, step 4) gets a link by email and sees only their business |
| `/app` | The businesses. `/b/<id>`: what waits for the owner, appointments, every call word for word |
| `/b/<id>/setup` | The five steps, and the settings afterwards. `/b/<id>/knowledge`: the facts. `/b/<id>/try`: type or talk to the rep |
| `POST /api/b/<id>/chat` | One typed turn: `{ text, call_id?, dry? }` in, `{ call_id, reply, tools }` out. Header `x-airep-key: <install key>` |
| `POST /openai/webhook` | OpenAI calls it when a phone call comes in (README, "Connect a phone number") |

**Where things are**
- `src/lib/agent.js` is the brain: `buildPrompts` (the instructions, written from the business's row and facts), `TOOLS`, `RUN` (what each
  tool really does), `turn` (one typed exchange), `voiceSession` (the voice model in front, the backend model with the tools behind it).
- `src/index.js` routes. `src/pages/` the screens (`setup.js`, `app.js`, `try.js`). `src/calls/call-session.js` the phone call handler.
- `src/gateways/` one outside service each, no reasoning: `openai.js`, `mailer.js`. `src/lib/site.js` reads a website into facts.
- `src/lib/ics.js`, `slots.js`, `time.js` are pure: calendar feeds, free times, time zones.
- `wrangler.json` is the template. `deploy.json` is this install, written by `scripts/setup.mjs`, never in git. `.key` holds the install
  key and the OpenAI key, never in git.

**Rules that keep it honest**
- **One brain, three ways in.** Typed chat, browser voice and the phone all use `buildPrompts` and `runTool`. Never give one channel its own
  prompt or tool code: the text suite would stop proving the phone.
- **The tools enforce, the prompt asks.** A rule that matters (a time must be free, a booking needs a name and a number, a transfer only in
  office hours) lives in `RUN`, with a `reason` and a `say` the model can use. The rep says "booked" only after `book_appointment` said so.
- **Text suite before voice.** After any change to `agent.js`: `npm run test:text`. A new behavior gets a scenario in `tests/scenarios.json`.
- Every row carries `business_id`. An owner sees only their business; the operator sees all. There is no sign up.
- Model time is capped per business per day (`CAP` in `src/index.js`).
- The phone path is built and was not yet proven on a live line when this was written. Say so if asked.
- Text shown to people: plain words, no em or en dashes.

**Run it here**: copy `.dev.vars.example` to `.dev.vars` (add your own `OPENAI_API_KEY` there to hear it answer), `npm install`,
`npm run dev`, open http://localhost:8833/start#key=local-key. **The checks**: `npm run check` (calendar feeds, free times, time zones, no
model), `npm run test:text -- --url http://localhost:8833`. Ship with `npm run setup`.
