import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma, serializable } from "./db";
import { AuthedRequest, requireAuth } from "./auth";
import { verifyFlag } from "./flags";

export const gameRouter = Router();
gameRouter.use(requireAuth);

async function unlockedLevelIds(userId: string): Promise<Set<string>> {
  const [first, unlocks] = await Promise.all([
    prisma.level.findFirst({ orderBy: { order: "asc" } }),
    prisma.unlock.findMany({ where: { userId } }),
  ]);
  const ids = new Set(unlocks.map((u) => u.levelId));
  if (first) ids.add(first.id);
  return ids;
}

gameRouter.get("/player/profile", async (req: AuthedRequest, res) => {
  const u = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      username: true,
      email: true,
      designation: true,
      role: true,
      reducedMotion: true,
      membership: { include: { team: { select: { id: true, name: true } } } },
    },
  });
  res.json(u);
});

gameRouter.get("/levels", async (req: AuthedRequest, res) => {
  const [levels, unlocked, solves] = await Promise.all([
    prisma.level.findMany({
      orderBy: { order: "asc" },
      include: {
        challenges: {
          where: { published: true, mode: "STORY" },
          select: { id: true },
        },
      },
    }),
    unlockedLevelIds(req.user!.id),
    prisma.solve.findMany({
      where: { userId: req.user!.id, competitionId: null },
      select: { challengeId: true },
    }),
  ]);
  const solved = new Set(solves.map((s) => s.challengeId));
  res.json(
    levels.map((l) => {
      const total = l.challenges.length;
      const done = l.challenges.filter((c) => solved.has(c.id)).length;
      const isUnlocked = unlocked.has(l.id);
      return {
        id: l.id,
        order: l.order,
        title: l.title,
        unlocked: isUnlocked,
        summary: isUnlocked ? l.summary : "[RECORD LOCKED]",
        total,
        done,
        completed: total > 0 && done === total,
      };
    }),
  );
});

gameRouter.get("/levels/:id", async (req: AuthedRequest, res) => {
  const unlocked = await unlockedLevelIds(req.user!.id);
  if (!unlocked.has(req.params.id))
    return res.status(403).json({ error: "Level locked" });
  const level = await prisma.level.findUnique({ where: { id: req.params.id } });
  if (!level) return res.status(404).json({ error: "Not found" });
  const [challenges, solves] = await Promise.all([
    prisma.challenge.findMany({
      where: { levelId: level.id, published: true, mode: "STORY" },
      select: {
        id: true,
        title: true,
        category: true,
        difficulty: true,
        points: true,
      },
    }),
    prisma.solve.findMany({
      where: { userId: req.user!.id, competitionId: null },
      select: { challengeId: true },
    }),
  ]);
  const solved = new Set(solves.map((s) => s.challengeId));
  res.json({
    id: level.id,
    title: level.title,
    summary: level.summary,
    challenges: challenges.map((c) => ({ ...c, solved: solved.has(c.id) })),
  });
});

// Challenge access check shared by describe / submit / hint
async function loadChallenge(
  userId: string,
  id: string,
  competitionId?: string,
) {
  const c = await prisma.challenge.findUnique({
    where: { id },
    include: { hints: { orderBy: { order: "asc" } } },
  });
  if (!c || !c.published) return null;
  if (c.mode === "STORY") {
    if (!c.levelId || !(await unlockedLevelIds(userId)).has(c.levelId))
      return null;
  } else {
    if (!competitionId || c.competitionId !== competitionId) return null;
    const now = new Date();
    const comp = await prisma.competition.findUnique({
      where: { id: competitionId },
    });
    const entry = await prisma.competitionEntry.findUnique({
      where: { competitionId_userId: { competitionId, userId } },
    });
    if (!comp || !entry || now < comp.startsAt || now > comp.endsAt)
      return null;
    if (
      entry.teamId &&
      !(await prisma.teamMember.findFirst({
        where: { userId, teamId: entry.teamId },
      }))
    )
      return null;
  }
  return c;
}

async function solveScope(
  userId: string,
  c: { id: string; mode: string },
  competitionId?: string,
) {
  if (c.mode === "STORY") return `story:${userId}:${c.id}`;
  const entry = await prisma.competitionEntry.findUnique({
    where: { competitionId_userId: { competitionId: competitionId!, userId } },
  });
  return `comp:${competitionId}:${entry?.teamId ?? userId}:${c.id}`;
}

gameRouter.get("/challenges", async (req: AuthedRequest, res) => {
  const unlocked = [...(await unlockedLevelIds(req.user!.id))];
  const list = await prisma.challenge.findMany({
    where: { published: true, mode: "STORY", levelId: { in: unlocked } },
    select: {
      id: true,
      title: true,
      category: true,
      difficulty: true,
      points: true,
      levelId: true,
    },
  });
  res.json(list);
});

gameRouter.get("/challenges/:id", async (req: AuthedRequest, res) => {
  const c = await loadChallenge(
    req.user!.id,
    req.params.id,
    req.query.competitionId as string | undefined,
  );
  if (!c) return res.status(404).json({ error: "Not found" });
  const scope = await solveScope(
    req.user!.id,
    c,
    req.query.competitionId as string | undefined,
  );
  const used = await prisma.hintUse.findMany({
    where: { scopeKey: { startsWith: `${scope}:hint:` } },
  });
  const usedIds = new Set(used.map((u) => u.hintId));
  res.json({
    id: c.id,
    title: c.title,
    category: c.category,
    difficulty: c.difficulty,
    points: c.points,
    description: c.description,
    story: c.story,
    solved: !!(await prisma.solve.findUnique({ where: { scopeKey: scope } })),
    hints: c.hints.map((h) => ({
      id: h.id,
      order: h.order,
      cost: h.cost,
      content: usedIds.has(h.id) ? h.content : null,
    })),
  });
});

const submitLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req as AuthedRequest).user?.id ?? "anon",
  message: { error: "Too many attempts. Slow down." },
});
const submitSchema = z.object({
  flag: z.string().min(1).max(200),
  competitionId: z.string().uuid().optional(),
});

gameRouter.post(
  "/challenges/:id/submit",
  submitLimiter,
  async (req: AuthedRequest, res) => {
    const p = submitSchema.safeParse(req.body);
    if (!p.success)
      return res.status(400).json({ error: "Invalid submission" });
    const userId = req.user!.id;
    const c = await loadChallenge(userId, req.params.id, p.data.competitionId);
    if (!c) return res.status(404).json({ error: "Not found" });

    const competitionId =
      c.mode === "COMPETITION" ? p.data.competitionId! : null;
    const membership = await prisma.teamMember.findUnique({
      where: { userId },
    });
    // Team context only counts if the user entered the competition as part of that team.
    let teamId: string | null = null;
    if (competitionId) {
      const entry = await prisma.competitionEntry.findUnique({
        where: { competitionId_userId: { competitionId, userId } },
      });
      teamId = entry?.teamId ?? null;
      if (teamId && membership?.teamId !== teamId)
        return res.status(403).json({ error: "Forbidden" });
    }
    const scopeKey = competitionId
      ? `comp:${competitionId}:${teamId ?? userId}:${c.id}`
      : `story:${userId}:${c.id}`;

    if (await prisma.solve.findUnique({ where: { scopeKey } }))
      return res.json({ correct: true, alreadySolved: true });

    const correct = verifyFlag(p.data.flag, c.flagSalt, c.flagHash);
    await prisma.submission.create({
      data: { userId, teamId, challengeId: c.id, competitionId, correct },
    });
    if (!correct)
      return res.json({ correct: false, message: "[VERIFICATION] rejected" });

    let newlyUnlocked: string | null = null;
    try {
      await serializable(async (tx) => {
        const spent = await tx.hintUse.findMany({
          where: { scopeKey: { startsWith: `${scopeKey}:hint:` } },
          include: { hint: true },
        });
        const penalty = competitionId
          ? spent.reduce((s, h) => s + h.hint.cost, 0)
          : 0;
        await tx.solve.create({
          data: {
            scopeKey,
            userId,
            teamId,
            challengeId: c.id,
            competitionId,
            points: Math.max(0, c.points - penalty),
          },
        });
        if (c.mode === "STORY" && c.levelId) {
          const [all, done] = await Promise.all([
            tx.challenge.findMany({
              where: { levelId: c.levelId, published: true, mode: "STORY" },
              select: { id: true },
            }),
            tx.solve.findMany({
              where: { userId, competitionId: null },
              select: { challengeId: true },
            }),
          ]);
          const doneIds = new Set(done.map((d) => d.challengeId));
          if (all.every((a) => doneIds.has(a.id))) {
            const cur = await tx.level.findUnique({ where: { id: c.levelId } });
            const next =
              cur &&
              (await tx.level.findFirst({
                where: { order: { gt: cur.order } },
                orderBy: { order: "asc" },
              }));
            if (next) {
              await tx.unlock.upsert({
                where: { userId_levelId: { userId, levelId: next.id } },
                update: {},
                create: { userId, levelId: next.id },
              });
              newlyUnlocked = next.id;
            }
          }
        }
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      )
        return res.json({ correct: true, alreadySolved: true });
      throw e;
    }
    res.json({
      correct: true,
      message: "[VERIFICATION] accepted",
      progression: newlyUnlocked
        ? "[REALITY GATE] next chapter available"
        : undefined,
      newlyUnlockedLevelId: newlyUnlocked,
    });
  },
);

gameRouter.post("/challenges/:id/hint", async (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const c = await loadChallenge(userId, req.params.id, req.body?.competitionId);
  if (!c) return res.status(404).json({ error: "Not found" });
  const scope = await solveScope(userId, c, req.body?.competitionId);
  const next = await serializable(async (tx) => {
    if (await tx.solve.findUnique({ where: { scopeKey: scope } })) return null;
    const used = await tx.hintUse.findMany({
      where: { scopeKey: { startsWith: `${scope}:hint:` } },
    });
    const next = c.hints.find((h) => !used.some((u) => u.hintId === h.id));
    if (!next) return null;
    await tx.hintUse.create({
      data: { userId, hintId: next.id, scopeKey: `${scope}:hint:${next.id}` },
    });
    return next;
  });
  if (!next)
    return res.status(409).json({ error: "Challenge solved or no more hints" });
  res.json({
    id: next.id,
    order: next.order,
    cost: next.cost,
    content: next.content,
  });
});

gameRouter.get("/player/progress", async (req: AuthedRequest, res) => {
  const solves = await prisma.solve.findMany({
    where: { userId: req.user!.id, competitionId: null },
    select: { challengeId: true, points: true, createdAt: true },
  });
  res.json({
    solved: solves.length,
    storyPoints: solves.reduce((s, x) => s + x.points, 0),
    solves,
  });
});

// "Inventory" = memory fragments from levels the player has completed
gameRouter.get("/player/inventory", async (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const levels = await prisma.level.findMany({
    include: {
      memories: true,
      challenges: {
        where: { published: true, mode: "STORY" },
        select: { id: true },
      },
    },
  });
  const solved = new Set(
    (
      await prisma.solve.findMany({
        where: { userId, competitionId: null },
        select: { challengeId: true },
      })
    ).map((s) => s.challengeId),
  );
  const done = levels.filter(
    (l) =>
      l.challenges.length > 0 && l.challenges.every((c) => solved.has(c.id)),
  );
  res.json({
    memories: done.flatMap((l) =>
      l.memories.map((m) => ({
        id: m.id,
        level: l.title,
        title: m.title,
        body: m.body,
      })),
    ),
    keys: done.map((l) => l.storyKey),
  });
});

// ---- Competitions ----
gameRouter.get("/competitions", async (_req, res) => {
  res.json(await prisma.competition.findMany({ orderBy: { startsAt: "asc" } }));
});
gameRouter.get("/competitions/:id", async (req, res) => {
  const comp = await prisma.competition.findUnique({
    where: { id: req.params.id },
  });
  if (!comp) return res.status(404).json({ error: "Not found" });
  res.json({ ...comp, serverTime: new Date().toISOString() });
});
gameRouter.get(
  "/competitions/:id/challenges",
  async (req: AuthedRequest, res) => {
    const comp = await prisma.competition.findUnique({
      where: { id: req.params.id },
    });
    const entry = await prisma.competitionEntry.findUnique({
      where: {
        competitionId_userId: {
          competitionId: req.params.id,
          userId: req.user!.id,
        },
      },
    });
    const now = new Date();
    if (!comp || !entry || now < comp.startsAt || now > comp.endsAt)
      return res.status(403).json({ error: "Forbidden" });
    res.json(
      await prisma.challenge.findMany({
        where: { published: true, mode: "COMPETITION", competitionId: comp.id },
        select: {
          id: true,
          title: true,
          category: true,
          difficulty: true,
          points: true,
        },
      }),
    );
  },
);
gameRouter.post("/competitions/:id/join", async (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const comp = await prisma.competition.findUnique({
    where: { id: req.params.id },
  });
  if (!comp || new Date() > comp.endsAt)
    return res.status(404).json({ error: "Not found" });
  const asTeam = req.body?.asTeam === true;
  const membership = asTeam
    ? await prisma.teamMember.findUnique({ where: { userId } })
    : null;
  if (asTeam && !membership)
    return res.status(400).json({ error: "You are not in a team" });
  await prisma.competitionEntry.upsert({
    where: { competitionId_userId: { competitionId: comp.id, userId } },
    update: {},
    create: {
      competitionId: comp.id,
      userId,
      teamId: membership?.teamId ?? null,
    },
  });
  res.json({ joined: true });
});

gameRouter.get("/leaderboard/:id", async (req, res) => {
  const solves = await prisma.solve.findMany({
    where: { competitionId: req.params.id },
    include: {
      user: { select: { username: true } },
      team: { select: { name: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const board = new Map<
    string,
    { name: string; kind: string; points: number; lastSolve: Date }
  >();
  for (const s of solves) {
    const key = s.teamId ?? s.userId;
    const row = board.get(key) ?? {
      name: s.team?.name ?? s.user.username,
      kind: s.teamId ? "team" : "solo",
      points: 0,
      lastSolve: s.createdAt,
    };
    row.points += s.points;
    row.lastSolve = s.createdAt;
    board.set(key, row);
  }
  // Tie-break (fixed in advance): earlier last-solve time ranks higher
  const rows = [...board.values()].sort(
    (a, b) =>
      b.points - a.points || a.lastSolve.getTime() - b.lastSolve.getTime(),
  );
  res.json(rows.map((r, i) => ({ rank: i + 1, ...r })));
});
