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
4. **The OpenAI key is theirs to type** (in their terminal, or later in the app under Settings, OpenAI). Never ask for it in the chat, never print `.key`. Run by you, the installer skips the key: tell them
   to run `npm run setup -- --openai` in their own terminal, where the key is not shown as they paste it.
5. The app opens in their browser: paste the website, check the business, connect the calendar and the email, talk to the rep.
6. Then `npm run test:text`: 24 scripted callers against two demo businesses, in practice mode. Show them what failed, if anything.
7. A real phone line comes last, when they ask for it: a spare Android phone, see "connect my phone" below and the `/phone` page.

**If the person says "connect my phone"** (the prompts on the `/phone` page say the same)
1. `cd phone`, then `npm install` the first time, then `npm run connect`. It prints one line per check. A cross tells you what the person
   has to do on the phone or the cable: say it in plain words, wait, run it again. When it says to look at the phone, they tick
   "Always allow from this computer" and tap Allow.
2. `node bridge.mjs` in the background starts the line in practice mode (nothing saved or emailed). With several businesses it lists
   them: ask which one. Tell the person when it prints "waiting for calls", show them the lines of their test call, and start it again
   with `--real` only when they say so.

| Page | What |
|---|---|
| `/start` | Login with the install key (`npm run setup -- --login` opens it with the key after the #). That person is the operator and sees every business |
| `/signin` | A business's owner (named by the operator in Setup, step 4) gets a link by email and sees only their business |
| `/app` | Opens the business. An install is one business unless its operator adds more: only then is there a list (`/app/all`) and a switch on the business's name in the header. The text suite's demo businesses (ids `demo-...`) are fixtures and show in no list; they open by their address |
| `/b/<id>` | Calls: what waits for the owner, appointments, every call word for word. The menu, in the order an owner works: Calls, the rep's name, Knowledge, Actions, Settings. The header also says whether the phone line answers |
| `/b/<id>/setup` | The six steps (website, business, calendar, email, meet the rep, phone line), one screen each in the phone guide's pattern. Afterwards it is Settings, four pages: Business, Calendar, Email, Phone line, and for the operator a fifth, OpenAI (the key in use, whether it works, the tokens it has left a minute, a new key). `/b/<id>/knowledge`: the facts and the website they are read from. `/b/<id>/try`: the rep's own page: talk or type to it, its voice, name, greeting and rules |
| `POST /api/b/<id>/chat` | One typed turn: `{ text, call_id?, dry? }` in, `{ call_id, reply, tools }` out. Header `x-airep-key: <install key>` |
| `POST /api/b/<id>/line/code` | The operator makes a business's line code (the button "Connect a phone" in Setup does the same). Shown once. The phone line sends its secret half as `x-airep-line`: that opens `POST /line/hello`, `/line/bye` (the phone disconnects itself: the code stops), `/line/list` and `/line/move` (the phone's own switch to another business of the install) and the voice doors, as the channel `line`, and nothing else |
| `POST /openai/webhook` | OpenAI calls it when a phone call comes in (README, "Connect a phone number") |

**Where things are**
- `src/lib/agent.js` is the brain: `buildPrompts` (the instructions, written from the business's row and facts), `TOOLS`, `RUN` (what each
  tool really does), `turn` (one typed exchange), `voiceSession` (the voice model in front, the backend model with the tools behind it).
- `src/index.js` routes. `src/pages/` the screens (`setup.js`, `app.js`, `try.js`). `src/calls/call-session.js` the phone call handler.
- `src/lib/connect.js` (the same file in AI Rep and in Envoy): the trail of what a call did (`record`), every email a call causes (`email`),
  connected actions (`connectPrompt`, `parseSpec`, `runAction`) and workflows (`fire`). `src/pages/actions.js` is its page.
- `src/gateways/` one outside service each, no reasoning: `openai.js`, `mailer.js`. `src/lib/site.js` reads a website into facts.
- `src/lib/ics.js`, `slots.js`, `time.js` are pure: calendar feeds, free times, time zones.
- `phone/` is a spare Android phone as the phone line, over USB, with no SIP: `guide.html` is the page at `/phone` (`src/pages/phone.js`
  serves it; Envoy serves the same file), `connect.mjs` checks a phone, `bridge.mjs` answers its calls through the browser voice door
  with a line code (`--code`, from Setup) or, with none, the install key, `phone.mjs` is the phone over adb, `helper/` the small program that carries call sound on the phone. `app/` is the Phone Line app: the same line with no cable and no computer, with its own README and build. It has its
  own `package.json`. The folder is the same in AI Rep and in Envoy, `bridge.mjs` aside: change both.
- `src/lib/keys.js`: the OpenAI key in use. The one the operator put in on Settings, OpenAI (encrypted in the table `settings`, tried before it
  is kept, never sent to a page: a page gets its last four characters), otherwise the installer's secret. The gateway asks it on every call.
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
- **A phone line holds a line code, never the install key.** One code per business, kept as a hash, turned off in Setup. The code decides
  the business, not the address it is sent to: "Move the phone here" in Setup (or `{ from }` to `/line/code`, or the phone's own `/line/move`)
  hands the code to another business and the phone needs nothing done to it. `npm run check:line`
  proves what it opens and what it does not, with no model and no phone. Run it after a change to `lineApi` or `repApi`.
- The SIP phone path is built and was not yet proven on a live line when this was written. Say so if asked. The Android phone in
  `phone/` answered one real incoming call on one phone (a Galaxy A07) on 2026-12-27; nothing else about it is proven. That call ran by the install
  key. A line code has not carried an incoming call yet. The Phone Line app that Setup names is in `phone/app`, its APK on the repository's
  releases: it has not answered a call for AI Rep yet either. Its `README.md`, "Where it stands", says what is proven: say that if asked.
- **An email to a caller is written by the server, never by the model.** `email_caller` is off until the owner ticks it in Settings,
  Email. It sends the booking of this call or stored facts and nothing else, to one address per call, at most 3 a call and 30 a day,
  from the address the rep reports to (when the install may send for its domain; otherwise from the rep's address, with answers going
  to the business) and with a hidden copy to it. Proven in practice and by the text suite; no real email had gone to a caller when
  this was written. A demo business never emails for real, only in practice.
- **Everything a call does goes on its trail.** An email goes out through `email()`, a row that is written gets a `record()`, a connected
  system is reached only through `runAction()`. Practice shows what would go out and sends nothing. A connected system's key is stored
  encrypted and never reaches the page, the model or the trail.
- Text shown to people: plain words, no em or en dashes.

**Run it here**: copy `.dev.vars.example` to `.dev.vars` (add your own `OPENAI_API_KEY` there to hear it answer), `npm install`,
`npm run dev`, open http://localhost:8833/start#key=local-key. **The checks**: `npm run check` (calendar feeds, free times, time zones, no
model), `npm run test:text -- --url http://localhost:8833`. Ship with `npm run setup`.
