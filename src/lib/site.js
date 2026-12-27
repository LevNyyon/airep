// The website reader: the home page and the pages a caller's questions are answered on, turned into short facts by one model call.
import openai from '../gateways/openai.js';

// only public web addresses: no local names, no private ranges
export function safeUrl(raw) {
  let u;
  try { u = new URL(/^[a-z]+:/i.test(String(raw).trim()) ? String(raw).trim() : `https://${String(raw).trim()}`); } catch { return null; }
  if (!['http:', 'https:'].includes(u.protocol)) return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes('.') || /(^|\.)(localhost|local|internal|lan|home|test)$/.test(h)) return null;
  if (/^(\d+\.){3}\d+$/.test(h) || h.includes(':') || h.startsWith('[')) return null; // no bare IPs at all
  return u;
}

const WANT = /faq|question|about|service|pric|rate|fee|cost|contact|hour|location|direction|insurance|polic|appointment|book|schedul|team|staff|doctor|provider|patient|new-|menu|area|payment|financ/i;
const SKIP = /\.(pdf|jpe?g|png|gif|svg|webp|zip|mp4|css|js|ico|xml)(\?|$)|\/(cart|checkout|login|account|wp-admin|wp-json|feed|tag|category|author)\b|blog\/.+|\/20\d\d\//i;

// the text chunks arrive with their HTML entities still in them
const NAMED = { nbsp: ' ', amp: '&', quot: '"', apos: "'", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', mdash: ', ', ndash: ' to ', hellip: '...', lt: '<', gt: '>' };
const plain = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? ' ').replace(/[\u2013\u2014]/g, ', ');

async function fetchPage(url) {
  let res;
  try { res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; AIRep/1.0; +https://rep.nyyon.com)', accept: 'text/html' }, signal: AbortSignal.timeout(9000) }); } catch { return null; }
  if (!res.ok || !(res.headers.get('content-type') || '').includes('html') || !safeUrl(res.url)) return null;
  let skip = 0, title = ''; const out = []; const links = [];
  await new HTMLRewriter()
    .on('script,style,noscript,svg,template,iframe,select', { element(el) { skip++; el.onEndTag(() => { skip--; }); } })
    .on('title', { text(t) { title += t.text; } })
    .on('a[href]', { element(el) { links.push(el.getAttribute('href')); } })
    .on('p,li,h1,h2,h3,h4,h5,tr,dt,dd,address,summary,br,div,section,article,header,footer', { element() { out.push('\n'); } })
    .onDocument({ text(t) { if (!skip) out.push(t.text); } })
    .transform(res).arrayBuffer();
  const text = plain(out.join('')).replace(/[ \t\r]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  return { url: res.url, title: plain(title).trim().slice(0, 120), text: text.slice(0, 14000), links };
}

// -> { pages: [{ url, title, text }] } or { error }
export async function readSite(raw) {
  const start = safeUrl(raw);
  if (!start) return { error: 'That does not look like a website address.' };
  const home = await fetchPage(start.href);
  if (!home) return { error: 'We could not open that website. Check the address, or add your facts by hand.' };
  const origin = new URL(home.url).origin; const seen = new Set([home.url.replace(/[#?].*$/, '').replace(/\/$/, '')]); const next = [];
  for (const href of home.links) {
    let u; try { u = new URL(href, home.url); } catch { continue; }
    const key = `${u.origin}${u.pathname}`.replace(/\/$/, '');
    if (u.origin !== origin || seen.has(key) || SKIP.test(u.pathname)) continue;
    seen.add(key); next.push({ href: key, score: WANT.test(u.pathname) ? 2 : u.pathname.split('/').filter(Boolean).length <= 1 ? 1 : 0 });
  }
  const more = (await Promise.all(next.sort((a, b) => b.score - a.score).slice(0, 7).map((n) => fetchPage(n.href)))).filter((p) => p && p.text.length > 200);
  return { pages: [home, ...more].map(({ url, title, text }) => ({ url, title, text })) };
}

const DISTILL = `You prepare the fact sheet a phone receptionist answers callers from. Below is the text of a business's website, page by page.
Write down every fact a caller might ask about. Use only what the text says: never add, guess or round.
Cover what is there: what the business does and each service, prices and fees, insurance and payment, the address, parking and directions, the service area, who works there, opening hours, how to book and what a first visit is like, policies (cancellation, new clients, refunds, emergencies), and each question of an FAQ as its own fact.
Leave out: marketing phrases, testimonials, menus, cookie and legal notices, blog posts.
Answer with JSON only, no code fence:
{"name":"the business name","kind":"what kind of business, two or three words","phone":"main phone or empty","address":"street address or empty","hours":{"mon":["09:00","17:00"],"tue":null} or null when the site gives no hours (24 hour clock, null for a closed day, all seven keys mon tue wed thu fri sat sun),"facts":[{"topic":"a short label, or the caller's question","text":"one to three plain sentences that stand on their own"}]}
Between 10 and 60 facts.`;

// pages -> { name, kind, phone, address, hours, facts: [{ topic, text }] }. A failed model call still keeps the pages' own text as facts.
export async function distill(env, pages) {
  const raw = pages.map((p) => ({ topic: p.title || p.url, text: p.text.slice(0, 1500) }));
  const body = pages.map((p) => `=== ${p.title} (${p.url})\n${p.text}`).join('\n\n').slice(0, 60000);
  const r = await openai.call(env, { op: 'respond', model: env.BRAIN_MODEL, instructions: DISTILL, input: [{ role: 'user', content: body }], timeout_ms: 90000 });
  if (r.error) return { facts: raw, rough: true, error: r.error };
  try {
    const j = JSON.parse(r.text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    const facts = (j.facts || []).filter((f) => f && f.topic && f.text).map((f) => ({ topic: String(f.topic).slice(0, 160), text: String(f.text).slice(0, 1500) })).slice(0, 80);
    if (!facts.length) return { facts: raw, rough: true };
    return { name: j.name || '', kind: j.kind || '', phone: j.phone || '', address: j.address || '', hours: j.hours && typeof j.hours === 'object' ? j.hours : null, facts };
  } catch { return { facts: raw, rough: true }; }
}
