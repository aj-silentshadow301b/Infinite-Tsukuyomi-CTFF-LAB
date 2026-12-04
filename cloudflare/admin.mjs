import { digest, fail, hex, id, json, short, uuid } from "./core.mjs";
const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const checks = {
  levelId: (v) => v === null || uuid(v),
  competitionId: (v) => v === null || uuid(v),
  mode: (v) => ["STORY", "COMPETITION"].includes(v),
  title: (v) => short(v, 1, 120),
  category: (v) => short(v, 1, 40),
  difficulty: (v) => integer(v, 1, 5),
  points: (v) => integer(v, 0, 10000),
  description: (v) => short(v, 1, 5000),
  story: (v) => short(v, 0, 2000),
};
export async function admin(db, user, method, parts, body) {
  if (!["ADMIN", "AUTHOR"].includes(user.role)) fail(403, "Forbidden");
  const [, area, key] = parts;
  const audit = (action, target) =>
    db.stmt(
      "INSERT INTO AuditLog(id,actorId,action,target) VALUES(?,?,?,?)",
      id(),
      user.id,
      action,
      target,
    );
  if (area === "competitions" && method === "POST") {
    if (user.role !== "ADMIN") fail(403, "Forbidden");
    const start = Date.parse(body.startsAt),
      end = Date.parse(body.endsAt);
    if (
      !short(body.name, 1, 80) ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end <= start
    )
      fail(400, "Invalid competition");
    const row = {
      id: id(),
      name: body.name,
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(end).toISOString(),
    };
    await db.batch([
      db.stmt(
        "INSERT INTO Competition(id,name,startsAt,endsAt) VALUES(?,?,?,?)",
        ...Object.values(row),
      ),
      audit("competition.create", row.id),
    ]);
    return json(row, 201);
  }
  if (area !== "challenges") fail(404, "Not found");
  if (method === "GET" && !key)
    return json(
      (
        await db.all(
          "SELECT id,title,category,difficulty,points,mode,published,levelId FROM Challenge",
        )
      ).map((c) => ({ ...c, published: !!c.published })),
    );
  const creating = method === "POST" && !key;
  if (!creating && !["PATCH", "DELETE"].includes(method))
    fail(404, "Not found");
  const current = creating
    ? { mode: "STORY", story: "", levelId: null, competitionId: null }
    : await db.first("SELECT * FROM Challenge WHERE id=?", key);
  if (!current) fail(404, "Challenge not found");
  if (method === "DELETE") {
    if (user.role !== "ADMIN") fail(403, "Forbidden");
    await db.batch([
      db.stmt("UPDATE Challenge SET published=0 WHERE id=?", key),
      audit("challenge.archive", key),
    ]);
    return json({ ok: true });
  }
  const data = {};
  for (const [k, check] of Object.entries(checks)) {
    if (body[k] !== undefined) {
      if (!check(body[k])) fail(400, "Invalid challenge");
      data[k] = body[k];
    } else if (creating && !(k in current)) fail(400, "Incomplete challenge");
  }
  const proposed = { ...current, ...data };
  if (proposed.mode === "STORY" ? !proposed.levelId : !proposed.competitionId)
    fail(400, "Choose a chapter or competition");
  if (creating || body.flag !== undefined) {
    if (!short(body.flag, 1, 200)) fail(400, "Invalid flag");
    data.flagSalt = hex(crypto.getRandomValues(new Uint8Array(16)));
    data.flagHash = await digest(data.flagSalt + body.flag.trim());
  }
  if (creating) {
    const hints = body.hints ?? [];
    if (
      !Array.isArray(hints) ||
      hints.some(
        (h) =>
          !h ||
          !short(h.content, 1, 20000) ||
          !integer(h.cost ?? 0, 0, 2147483647),
      )
    )
      fail(400, "Invalid hints");
    const row = { ...current, ...data, id: id() },
      cols = Object.keys(row);
    await db.batch([
      db.stmt(
        "INSERT INTO Challenge(" +
          cols.join(",") +
          ") VALUES(" +
          cols.map(() => "?").join(",") +
          ")",
        ...Object.values(row),
      ),
      ...hints.map((h, i) =>
        db.stmt(
          'INSERT INTO Hint(id,challengeId,"order",content,cost) VALUES(?,?,?,?,?)',
          id(),
          row.id,
          i + 1,
          h.content,
          h.cost ?? 0,
        ),
      ),
      audit("challenge.create", row.id),
    ]);
    return json({ id: row.id }, 201);
  }
  if (body.published !== undefined) {
    if (user.role !== "ADMIN") fail(403, "Only admins can publish");
    if (typeof body.published !== "boolean")
      fail(400, "Invalid publication status");
    data.published = Number(body.published);
  }
  const cols = Object.keys(data);
  if (cols.length)
    await db.batch([
      db.stmt(
        "UPDATE Challenge SET " +
          cols.map((k) => k + "=?").join(",") +
          " WHERE id=?",
        ...Object.values(data),
        key,
      ),
      audit("challenge.update", key),
    ]);
  return json({ ok: true });
}
