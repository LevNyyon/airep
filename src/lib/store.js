// The database, in a few words. Every helper takes env first.
export const now = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();
export const one = (env, sql, ...b) => env.DB.prepare(sql).bind(...b).first();
export const all = async (env, sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results;
export const run = (env, sql, ...b) => env.DB.prepare(sql).bind(...b).run();

export async function getBiz(env, id) {
  const b = await one(env, 'SELECT * FROM businesses WHERE id = ?', id);
  if (b) { try { b.hours = JSON.parse(b.hours || '{}'); } catch { b.hours = {}; } }
  return b;
}
export const getFacts = (env, id) => all(env, 'SELECT * FROM facts WHERE business_id = ? ORDER BY id', id);
export const logTurn = (env, callId, role, text, data) => run(env, 'INSERT INTO turns (call_id, role, text, data, at) VALUES (?,?,?,?,?)', callId, role, String(text || '').slice(0, 4000), data ? JSON.stringify(data).slice(0, 8000) : null, now());
export async function openCall(env, biz, { id = uid(), channel, caller = '', dry = false }) {
  await run(env, 'INSERT INTO calls (id, business_id, channel, caller, dry, started_at) VALUES (?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING', id, biz.id, channel, caller, dry ? 1 : 0, now());
  return one(env, 'SELECT * FROM calls WHERE id = ? AND business_id = ?', id, biz.id);
}
// how many calls of a channel a business started today: the cap on open sign ups spending model time
export const callsToday = async (env, bizId, channel) => (await one(env, "SELECT COUNT(*) n FROM calls WHERE business_id = ? AND channel = ? AND started_at > datetime('now','-1 day')", bizId, channel)).n;
