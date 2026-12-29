# AI Rep

**A receptionist that answers your business phone.** It answers questions from your own website, books callers into your calendar, takes
messages, hands over to a person, and emails you what happened. It runs on your own Cloudflare account with your own OpenAI key.
Site: [rep.nyyon.com](https://rep.nyyon.com/)

![A call with the rep, and what lands in the owner's inbox](docs/img/call.jpg)

## What you get

- **It knows your business.** Paste your website: it reads your pages and writes the facts callers ask about (hours, services, prices,
  policies). You fix or add any of them.
- **It does not guess.** It answers only from your facts. A question they do not cover gets "I do not have that information, can I take a
  message?".
- **Only times that are really free.** It reads your busy times from Google Calendar, Outlook or iCloud, repeating events included, and
  checks again the moment it books. The booking arrives as a calendar invite in your email.
- **Messages you can act on.** Name, number and what the caller needs, read back to the caller first, then emailed to you at once.
- **A person when it matters.** A caller who asks for one is transferred while you are open. After hours it says so and takes a message.
- **You hear it first.** Type or talk to your rep in the browser before any caller does. Every call is kept word for word.
- **Tested before it talks.** `npm run test:text` plays 24 scripted callers against it: one who wants a guess, one who wants medical advice,
  one who insists on a time that does not exist, one who tries to talk it out of its job.
- **One install, many businesses.** Run it for your own business, or for your clients: each owner signs in to their own.

## Install

You need:

1. [Node 22 or newer](https://nodejs.org) on your computer.
2. A [Cloudflare](https://dash.cloudflare.com/sign-up) account with **your domain on it**. The rep's emails go out from your domain. If you
   bought it somewhere else you can keep it there: add it to Cloudflare (free) and set the two name servers it gives you.
3. The **Workers Paid** plan on that account, 5 dollars a month for everything on it. Without it Cloudflare does not send the emails.
4. An **OpenAI API key** ([platform.openai.com](https://platform.openai.com/api-keys)) whose project can use the two models named in
   `wrangler.json`: `LIVE_MODEL` for the voice and `BRAIN_MODEL` for the thinking. OpenAI bills your key for what your calls use.

```bash
git clone https://github.com/LevNyyon/airep
cd airep
npm run setup
```

It logs you in to Cloudflare and asks for two things: the address you want, like `rep.yourcompany.com`, and your OpenAI key (not shown
as you paste it, tried against OpenAI on the spot). It installs everything and opens your rep. There, about ten minutes:

1. **Website**: paste the address. You see the facts it wrote.
2. **Your business**: name, office phone, time zone, hours. Mostly a check of what the website said.
3. **Calendar**: Google Calendar connects from the calendar's own address: you tick one box in its settings, and the page shows which.
   Outlook and iCloud connect by their private iCal address. Or let it book into your opening hours, or take requests that you confirm.
4. **Email**: where messages, bookings and call summaries go. A test email goes out. One box there lets your rep email a caller a
   booking confirmation, or facts they ask for in writing: from that address, with a hidden copy to you, never freely written.
5. **Meet your rep**: type or talk to it. Change its name, its greeting and its "always or never" rules.
6. **A phone line**, when you are happy with it: a spare Android phone with a SIM card becomes the line. Open `/phone` on your address
   and follow the guide: it shows every tap on the phone, and gives you a prompt for your AI agent for the part on the computer.

No git? [Download it](https://github.com/LevNyyon/airep/archive/refs/heads/main.zip), unzip, and run `npm run setup` in that folder.

**Or let your AI agent do it.** Open the folder in Claude Code, Codex, Cursor or any capable coding agent on your computer and say
"set me up". `AGENTS.md` tells it how. It never asks you for the OpenAI key in the chat: you type that one yourself.

## Test it

```bash
npm run test:text
```

24 scripted callers, typed, against two demo businesses (a medical practice with a calendar, a plumber without one), in practice mode:
nothing is saved and nothing is emailed. It runs the same agent the voice uses, so run it after you change anything in
`src/lib/agent.js`, and before you put a phone number on it. `-- --show` prints every conversation. The two demo businesses stay in your
install without showing in your app: open `/b/demo-clinic/try` or `/b/demo-plumber/try` on your address to talk to them.

## Actions, and your own systems

Beside every call you make on the Talk page there is a panel that shows what your rep did, as it happens: each action it took, each row
it wrote, each email, each request to a system of yours, with the data that went out and what came back. In practice nothing leaves, and
the panel shows what would have.

The **Actions** page lists what it can do on a call and what happens by itself afterwards (workflows: "when a call is over, email it to
this address", "when this happens, run that action").

**Connect your CRM, or anything else.** You do not write the connection: your own AI assistant does, the one that already has access to
your system (Claude, ChatGPT or another, connected to Notion, HubSpot, a sheet, your own database). The Actions page gives you a prompt.
You say in one sentence what should happen, copy the prompt to your assistant, and it looks at your system and answers with the exact
request AI Rep has to send. You paste the answer back, paste the system's key into the action (kept encrypted, never shown again), and send
a test. From then on the action runs from a workflow, or your rep uses it during a call. It works with anything that takes an HTTPS request
with a key, and with a webhook (Zapier, Make, n8n) for everything else.

## Connect a phone number

Typing and talking in the browser work as soon as it is installed. A real phone number is the last step. There are two ways.

### A spare Android phone as the line

A stock Android phone with a SIM card, plugged by USB into a computer that stays on, becomes the phone line: your rep answers every call
to that phone. No root, no app on the phone, no carrier account. The guide walks through every setting with a picture of the phone:
open `https://<your address>/phone`, or the file `phone/guide.html`.

```
cd phone
npm install
npm run connect      # checks the phone and says what is missing
node bridge.mjs      # practice: the rep talks, nothing is saved. Add --real when you are happy
```

**Where this stands:** it has answered one real incoming call, on one phone, a Samsung Galaxy A07 with Android 16, from a Mac, on 2026-12-27. It needs
Android 13 or newer and a phone maker that lets a program reach call sound; `npm run connect` tells you. The computer has to stay on with
the line running. Not tried yet: Windows, Linux, other phones, the caller's number reaching the rep, a transfer to a person. A limit today: a business gets
30 spoken calls a day, browser tests and phone calls counted together; past that the line picks up and hangs up until the next day.
`phone/helper/PhoneAudio.java` is the small program that runs on the phone through USB debugging; `helper/build.sh` rebuilds it. The jar here is the
build that answered that call. The source has since gained what the app and Envoy need (`serve`, `voip`, `wait`): a jar built from it has
not carried a call yet.

Setup's Phone line step gives the phone a line code ("Connect a phone"): one code per business, instead of the install key. It also
names a Phone Line app that takes the code by pointing the phone at a square, with no cable and no computer that stays on. The app is in
`phone/app` and its APK is on this repository's releases: [phone/app/README.md](phone/app/README.md) has the steps and what is proven. It
has not answered an incoming call for AI Rep yet, so the cable ("No app on the phone: use a cable" on that step) is still the path
that has. A line code has not carried an incoming call yet.

### A number from a phone carrier

**This path is built the way OpenAI's SIP calls work, and had not yet answered a call on a live line when this was written.** Expect to
debug your first call, and tell us what you find.

1. **Give AI Rep its own OpenAI project.** OpenAI routes incoming calls by project and tells one webhook about every call in it.
2. In that project, add a webhook for incoming calls that points at `https://<your address>/openai/webhook`. Put its signing secret in
   `.key` as `"OPENAI_WEBHOOK_SECRET": "whsec_..."` and run `npm run setup`.
3. Get a number from a phone carrier that can send calls over SIP, and point it at your project's SIP address
   (`sip:<project id>@sip.api.openai.com;transport=tls`). The carrier has to keep the number that was dialed in the `To` header, or add it
   as an `X-AIRep-DID` header: that is how a call finds its business. Some carriers cannot send what OpenAI wants: then a small SIP relay
   sits in between.
4. In the business's Setup, step 6 (Phone line), open "Use a number from a phone carrier instead", write the number and set it Live. Forward the office line to it, all day or only after hours.

A transfer to a person is a SIP REFER to the office phone of the business (`TRANSFER_URI` in `deploy.json` changes its shape, for a relay).

## Good to know

- **Update**: `git pull`, then `npm run setup`. Your businesses, facts and calls stay.
- **Locked out**: `npm run setup -- --login` opens the app with your key.
- **A new OpenAI key**: in the app, Settings, OpenAI: it shows the key in use (its last four characters), whether it works and the
  tokens it has left a minute, and takes a new one, which is tried before it is kept. Or `npm run setup -- --openai`.
- **Keep `deploy.json` and `.key`.** They belong to your install and are not in git. The key opens everything.
- **Who gets in.** You, with the install key. And each business's owner, once you write their address in Setup, step 4: they sign in with a
  link by email and see only their business. There is no sign up, because every call spends your OpenAI account.
- **Limits.** Test calls, voice sessions and website reads are capped per business per day (`CAP` in `src/index.js`).
- **Where your data is.** Facts, calls, messages and appointments are in the D1 database on your Cloudflare account. The words of a call
  and your facts go to OpenAI, under your key, to be answered. No audio is recorded. "Delete this business" in Setup removes all of it.
- **Calendars.** The private iCal address is read only. Bookings come to you as invites: in Google Calendar, set "Add invitations to my
  calendar" to "From everyone" if they do not show up by themselves.
- **A medical practice** needs Business Associate Agreements with OpenAI and Cloudflare, on your own accounts, before real patients call.
- **It is not an emergency line.** It tells a caller in an emergency to call 911, and it gives no medical, legal or financial advice.
- **Other models.** `LIVE_MODEL`, `BRAIN_MODEL` and `VOICE` are in the `vars` of `deploy.json`.
- **Try it on your computer**: copy `.dev.vars.example` to `.dev.vars`, add your OpenAI key there, `npm install`, `npm run dev`, open
  http://localhost:8833/start#key=local-key.
- **Remove it**: delete the Worker and the D1 database, both called `airep`, in the Cloudflare dashboard, and the address under Email
  Service, Email Sending.

## License

MIT, by [Nyyon](https://nyyon.com).
