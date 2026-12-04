import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { handleApi } from "../cloudflare/api.mjs";
import { importSnapshot } from "../cloudflare/transfer.mjs";
import { digest } from "../cloudflare/core.mjs";
const require = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
);
const bcrypt = require("bcryptjs");
const sql = new DatabaseSync(":memory:");
sql.exec(
  readFileSync(new URL("../cloudflare/schema.sql", import.meta.url), "utf8"),
);
class Statement {
  constructor(query, args = []) {
    this.s = sql.prepare(query);
    this.args = args;
  }
  bind(...args) {
    this.args = args;
    return this;
  }
  all() {
    return { results: this.s.all(...this.args) };
  }
  first() {
    return this.s.get(...this.args) ?? null;
  }
  run() {
    return this.s.run(...this.args);
  }
}
const env = {
  DB: {
    prepare: (q) => new Statement(q),
    batch: (stmts) => {
      sql.exec("BEGIN");
      try {
        const rows = stmts.map((s) => s.all());
        sql.exec("COMMIT");
        return rows;
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    },
  },
  PASSWORDS: {
    idFromName: (x) => x,
    get: () => ({
      fetch: async (_, init) => {
        const { password, hash } = JSON.parse(init.body);
        return Response.json(
          hash
            ? bcrypt.compareSync(password, hash)
            : bcrypt.hashSync(password, 4),
        );
      },
    }),
  },
  TRANSFER_KEY: "local-test-only",
};
const { tables } = await import("../cloudflare/transfer.mjs");
const snap = Object.fromEntries(tables.map((t) => [t, []]));
const user = crypto.randomUUID(),
  level = crypto.randomUUID(),
  next = crypto.randomUUID(),
  challenge = crypto.randomUUID(),
  arena = crypto.randomUUID(),
  comp = crypto.randomUUID();
const time = new Date().toISOString(),
  password = "local-password-test";
snap.User.push({
  id: user,
  email: "archive@example.invalid",
  username: "test_keeper",
  role: "ADMIN",
  designation: "keeper",
  passwordHash: bcrypt.hashSync(password, 4),
  reducedMotion: false,
  createdAt: time,
});
snap.Level.push(
  ...[level, next].map((id, order) => ({
    id,
    order,
    slug: id,
    title: "Chapter " + order,
    storyKey: id,
    summary: "Story",
  })),
);
snap.Competition.push({
  id: comp,
  name: "Arena",
  startsAt: "2020-01-01T00:00:00.000Z",
  endsAt: "2099-01-01T00:00:00.000Z",
});
const flagHash = await digest("salttest flag");
for (const [key, mode] of [
  [challenge, "STORY"],
  [arena, "COMPETITION"],
]) {
  snap.Challenge.push({
    id: key,
    mode,
    levelId: mode === "STORY" ? level : null,
    competitionId: mode === "STORY" ? null : comp,
    title: "Test",
    category: "Puzzle",
    difficulty: 1,
    points: 100,
    description: "Evidence",
    story: "Story",
    flagSalt: "salt",
    flagHash,
    published: true,
    createdAt: time,
  });
  snap.Hint.push({
    id: crypto.randomUUID(),
    challengeId: key,
    order: 1,
    content: "Clue",
    cost: 15,
  });
}
snap.Memory.push({
  id: crypto.randomUUID(),
  levelId: level,
  title: "Memory",
  body: "Memory",
});
const req = () =>
  new Request("https://local/api/internal/import", {
    method: "POST",
    headers: { authorization: "Bearer " + env.TRANSFER_KEY },
    body: JSON.stringify(snap),
  });
assert.equal((await importSnapshot(req(), env)).status, 200);
assert.equal((await importSnapshot(req(), env)).status, 200);
function client() {
  let cookie = "";
  return async (path, method = "GET", body, status = 200) => {
    const r = await handleApi(
      new Request("https://local/api/v1/" + path, {
        method,
        headers: { cookie, "X-Requested-With": "tsukuyomi" },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    );
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    const data = await r.json();
    assert.equal(r.status, status, path + " " + JSON.stringify(data));
    return data;
  };
}
const a = client(),
  b = client();
await a("player/profile", "GET", undefined, 401);
await a("auth/login", "POST", { email: "archive@example.invalid", password });
await b(
  "auth/register",
  "POST",
  { email: "player@example.invalid", username: "player", password },
  201,
);
await b("admin/challenges", "GET", undefined, 403);
assert.equal((await a("levels"))[1].unlocked, false);
assert.equal((await a("challenges/" + challenge)).hints[0].content, null);
await a("challenges/" + challenge + "/submit", "POST", { flag: "wrong" });
await a("challenges/" + challenge + "/submit", "POST", { flag: "test flag" });
await a("challenges/" + challenge + "/submit", "POST", { flag: "test flag" });
assert.equal((await a("player/progress")).solved, 1);
assert.equal((await a("levels"))[1].unlocked, true);
assert.equal((await a("player/inventory")).memories.length, 1);
const team = await a("teams", "POST", { name: "Smoke team" }, 201);
const invite = await a("teams/" + team.id + "/invite", "POST", {});
await b("teams/join", "POST", { code: invite.code });
assert.equal((await b("teams/" + team.id)).members.length, 2);
for (const p of [a, b])
  await p("competitions/" + comp + "/join", "POST", { asTeam: true });
await a("challenges/" + arena + "/hint", "POST", { competitionId: comp });
assert.equal(
  (await b("challenges/" + arena + "?competitionId=" + comp)).hints[0].content,
  "Clue",
);
await b("challenges/" + arena + "/submit", "POST", {
  flag: "test flag",
  competitionId: comp,
});
assert.equal((await a("leaderboard/" + comp))[0].points, 85);
await a("challenges/" + arena + "/hint", "POST", { competitionId: comp }, 409);
const draft = await a(
  "admin/challenges",
  "POST",
  {
    levelId: level,
    title: "QA",
    category: "QA",
    difficulty: 1,
    points: 10,
    description: "Case",
    flag: "correct",
  },
  201,
);
await a("admin/challenges/" + draft.id, "PATCH", { published: true });
await a("admin/challenges/" + draft.id, "DELETE");
await a("auth/logout", "POST");
await a("auth/login", "POST", { email: "archive@example.invalid", password });
assert.equal((await a("player/progress")).solved, 1);
console.log(
  "Passed snapshot verification, legacy login, access controls, scoring, unlocks, team hints, leaderboard, admin, and session persistence.",
);
