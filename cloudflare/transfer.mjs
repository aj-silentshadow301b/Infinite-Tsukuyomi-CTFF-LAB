import { database, digest, fail, json } from "./core.mjs";
export const tables = [
  "User",
  "Team",
  "TeamMember",
  "Level",
  "Competition",
  "Challenge",
  "Hint",
  "Memory",
  "CompetitionEntry",
  "Submission",
  "Solve",
  "HintUse",
  "Unlock",
  "AuditLog",
];
function canonical(snapshot) {
  return JSON.stringify(
    tables.map((table) => [
      table,
      [...snapshot[table]]
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map((row) =>
          Object.keys(row)
            .sort()
            .map((k) => [
              k,
              typeof row[k] === "boolean" ? Number(row[k]) : row[k],
            ]),
        ),
    ]),
  );
}
// Enabled only during the one-time cutover. Receives data exclusively from the authenticated old service.
export async function importSnapshot(request, env) {
  if (
    !env.TRANSFER_KEY ||
    request.method !== "POST" ||
    request.headers.get("Authorization") !== "Bearer " + env.TRANSFER_KEY
  )
    return json({ error: "Not found" }, 404);
  const db = database(env.DB);
  const snapshot = await request.json();
  if (!tables.every((k) => Array.isArray(snapshot[k])))
    fail(400, "Incomplete snapshot");
  const hash = await digest(canonical(snapshot));
  const finished = await db.first("SELECT digest FROM Transfer WHERE id=1");
  if (finished)
    return finished.digest === hash
      ? json({ ok: true, digest: hash })
      : json({ error: "Transfer already complete" }, 409);
  const inserts = [];
  for (const table of tables) {
    const columns = (await db.all('PRAGMA table_info("' + table + '")')).map(
      (c) => c.name,
    );
    for (const row of snapshot[table]) {
      if (
        Object.keys(row).length !== columns.length ||
        !columns.every((k) => Object.hasOwn(row, k))
      )
        fail(400, "Incompatible record");
      inserts.push(
        db.stmt(
          'INSERT INTO "' +
            table +
            '" (' +
            columns.map((k) => '"' + k + '"').join(",") +
            ") VALUES (" +
            columns.map(() => "?").join(",") +
            ") ON CONFLICT(id) DO NOTHING",
          ...columns.map((k) =>
            typeof row[k] === "boolean" ? Number(row[k]) : row[k],
          ),
        ),
      );
    }
  }
  if (inserts.length) await db.batch(inserts);
  const copied = {};
  for (const table of tables)
    copied[table] = await db.all('SELECT * FROM "' + table + '"');
  if ((await digest(canonical(copied))) !== hash)
    return json({ error: "Record verification failed" }, 409);
  await db.run("INSERT INTO Transfer(id,digest) VALUES(1,?)", hash);
  return json({
    ok: true,
    digest: hash,
    counts: Object.fromEntries(tables.map((t) => [t, copied[t].length])),
  });
}
