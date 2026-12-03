import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
if (!process.env.DATABASE_URL || process.env.NODE_ENV === "production")
  throw new Error("Run only against a disposable test database");
const require = createRequire(import.meta.url);
const { app } = require("../apps/api/dist/app.js");
const { prisma } = require("../apps/api/dist/db.js");
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const origin = `http://127.0.0.1:${server.address().port}/api/v1`;
const tag = randomBytes(5).toString("hex");
const users = [];
const clients = [];
const password = randomBytes(16).toString("hex");
const comp = "40000000-0000-4000-8000-000000000000";
const c1 = "30000000-0000-4000-8000-000000000000";
const c2 = "30000000-0000-4000-8000-000000000001";
const arena1 = "50000000-0000-4000-8000-000000000000";
let teamId, otherCompetition, extraChallenge;
function client() {
  let cookie = "";
  return async (path, method = "GET", body, expected = 200, csrf = true) => {
    const res = await fetch(origin + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(csrf ? { "X-Requested-With": "tsukuyomi" } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.headers.get("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    const data = await res.json();
    assert.equal(
      res.status,
      expected,
      `${method} ${path}: ${JSON.stringify(data)}`,
    );
    return data;
  };
}
try {
  for (let i = 0; i < 4; i++) {
    const call = client();
    clients.push(call);
    const user = await call(
      "/auth/register",
      "POST",
      {
        email: `qa_${tag}_${i}@example.invalid`,
        username: `qa_${tag}_${i}`,
        password,
      },
      201,
    );
    users.push(user.id);
  }
  const [a, b, c, d] = clients;
  await client()("/player/profile", "GET", undefined, 401);
  await a("/teams", "POST", { name: `qa_${tag}` }, 403, false);
  await a("/admin/challenges", "GET", undefined, 403);
  const levels = await a("/levels");
  assert.equal(levels.length, 8);
  assert.equal(levels.filter((l) => l.unlocked).length, 1);
  await a(`/levels/${levels[1].id}`, "GET", undefined, 403);
  const detail = await a(`/challenges/${c1}`);
  assert.ok(!("flagHash" in detail));
  assert.ok(detail.hints.every((h) => h.content === null));
  assert.equal(
    (await a(`/challenges/${c1}/submit`, "POST", { flag: "wrong" })).correct,
    false,
  );
  const duplicate = await Promise.all(
    Array.from({ length: 3 }, () =>
      a(`/challenges/${c1}/submit`, "POST", {
        flag: "TSUKUYOMI{first_awakened}",
      }),
    ),
  );
  assert.ok(duplicate.every((r) => r.correct));
  assert.equal((await a("/player/progress")).solved, 1);
  await a(`/challenges/${c2}/submit`, "POST", {
    flag: "TSUKUYOMI{archive_open}",
  });
  assert.equal((await a("/levels"))[1].unlocked, true);
  assert.equal((await a("/player/inventory")).memories.length, 1);
  const team = await a("/teams", "POST", { name: `qa_${tag}` }, 201);
  teamId = team.id;
  await b(`/teams/${teamId}`, "GET", undefined, 403);
  const invite = await a(`/teams/${teamId}/invite`, "POST");
  await b("/teams/join", "POST", { code: invite.code });
  await c("/teams/join", "POST", { code: invite.code }, 400);
  const secondInvite = await a(`/teams/${teamId}/invite`, "POST");
  const raced = await Promise.all(
    [c, d].map(async (call) => {
      try {
        await call("/teams/join", "POST", { code: secondInvite.code });
        return true;
      } catch {
        return false;
      }
    }),
  );
  assert.equal(raced.filter(Boolean).length, 1);
  await a(`/challenges/${arena1}?competitionId=${comp}`, "GET", undefined, 404);
  await a(`/competitions/${comp}/join`, "POST", { asTeam: true });
  await b(`/competitions/${comp}/join`, "POST", { asTeam: true });
  const h = await a(`/challenges/${arena1}/hint`, "POST", {
    competitionId: comp,
  });
  assert.equal(h.cost, 15);
  const shared = await b(`/challenges/${arena1}?competitionId=${comp}`);
  assert.ok(shared.hints[0].content);
  await b(`/challenges/${arena1}/submit`, "POST", {
    competitionId: comp,
    flag: "TSUKUYOMI{eclipse_signal}",
  });
  await a(`/challenges/${arena1}/submit`, "POST", {
    competitionId: comp,
    flag: "TSUKUYOMI{eclipse_signal}",
  });
  const board = await a(`/leaderboard/${comp}`);
  assert.equal(board.find((r) => r.name === `qa_${tag}`).points, 185);
  await a(`/challenges/${arena1}/hint`, "POST", { competitionId: comp }, 409);
  otherCompetition = await prisma.competition.create({
    data: {
      name: `qa_${tag}`,
      startsAt: new Date(Date.now() - 60000),
      endsAt: new Date(Date.now() + 60000),
    },
  });
  await a(`/competitions/${otherCompetition.id}/join`, "POST", {});
  await a(
    `/challenges/${arena1}?competitionId=${otherCompetition.id}`,
    "GET",
    undefined,
    404,
  );
  assert.equal(
    (await a(`/competitions/${otherCompetition.id}/challenges`)).length,
    0,
  );
  await prisma.user.update({
    where: { id: users[0] },
    data: { role: "ADMIN" },
  });
  extraChallenge = await a(
    "/admin/challenges",
    "POST",
    {
      mode: "COMPETITION",
      competitionId: otherCompetition.id,
      title: `qa_${tag}`,
      category: "Encoding",
      difficulty: 1,
      points: 100,
      description: "A test record",
      story: "Keep this story",
      flag: "TSUKUYOMI{test}",
    },
    201,
  );
  await a(`/admin/challenges/${extraChallenge.id}`, "PATCH", {
    published: true,
  });
  const published = await prisma.challenge.findUnique({
    where: { id: extraChallenge.id },
  });
  assert.equal(published.mode, "COMPETITION");
  assert.equal(published.story, "Keep this story");
  await a(`/admin/challenges/${extraChallenge.id}`, "DELETE");
  assert.equal(
    (await prisma.challenge.findUnique({ where: { id: extraChallenge.id } }))
      .published,
    false,
  );
  await prisma.$disconnect();
  execFileSync(
    process.execPath,
    ["apps/api/node_modules/tsx/dist/cli.mjs", "apps/api/prisma/seed.ts"],
    { stdio: "pipe" },
  );
  assert.equal((await a("/player/progress")).solved, 2);
  await a("/auth/logout", "POST");
  await a("/player/profile", "GET", undefined, 401);
  await a("/auth/login", "POST", {
    email: `qa_${tag}_0@example.invalid`,
    password,
  });
  assert.equal((await a("/player/progress")).solved, 2);
  console.log(
    "PASS: authentication, CSRF, admin permissions, locked chapters, flag privacy, duplicate scoring, progression, archive, team access, invite races, scoped competition access, shared hint costs, idempotent seeding, logout and login persistence.",
  );
} finally {
  await new Promise((r) => server.close(r));
  await prisma.hintUse.deleteMany({ where: { userId: { in: users } } });
  await prisma.submission.deleteMany({ where: { userId: { in: users } } });
  await prisma.solve.deleteMany({ where: { userId: { in: users } } });
  await prisma.unlock.deleteMany({ where: { userId: { in: users } } });
  await prisma.competitionEntry.deleteMany({
    where: { userId: { in: users } },
  });
  await prisma.teamMember.deleteMany({ where: { userId: { in: users } } });
  if (teamId) await prisma.team.delete({ where: { id: teamId } });
  if (extraChallenge)
    await prisma.challenge.delete({ where: { id: extraChallenge.id } });
  await prisma.auditLog.deleteMany({ where: { actorId: { in: users } } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
  if (otherCompetition)
    await prisma.competition.delete({ where: { id: otherCompetition.id } });
  await prisma.$disconnect();
}
