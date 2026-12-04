export const id = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
export const digest = async (value) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export function json(value, status = 200, headers = {}) {
  return Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}
export function database(db) {
  const stmt = (sql, ...args) =>
    args.length ? db.prepare(sql).bind(...args) : db.prepare(sql);
  return {
    stmt,
    first: (sql, ...args) => stmt(sql, ...args).first(),
    all: async (sql, ...args) => (await stmt(sql, ...args).all()).results,
    run: (sql, ...args) => stmt(sql, ...args).run(),
    batch: (statements) => db.batch(statements),
  };
}
export const short = (value, min, max) =>
  typeof value === "string" && value.length >= min && value.length <= max;
export const uuid = (value) =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export async function limited(db, key, seconds, max) {
  const t = Date.now(),
    end = t + seconds * 1000;
  const row = await db.first(
    "INSERT INTO Throttle(key,hits,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING hits",
    key,
    end,
    t,
    t,
  );
  if (row.hits > max) fail(429, "Too many attempts. Try again later.");
  if (Math.random() < 0.02)
    await db.batch([
      db.stmt("DELETE FROM Throttle WHERE expires<=?", t),
      db.stmt("DELETE FROM Session WHERE expires<=?", t),
    ]);
}
