import { Router } from "express";
import { z } from "zod";
import { prisma } from "./db";
import { AuthedRequest, requireAuth, requireRole } from "./auth";
import { hashFlag, newSalt } from "./flags";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN", "AUTHOR"));

const audit = (actorId: string, action: string, target: string) =>
  prisma.auditLog.create({ data: { actorId, action, target } });

const base = z.object({
  levelId: z.string().uuid().nullable().optional(),
  competitionId: z.string().uuid().nullable().optional(),
  mode: z.enum(["STORY", "COMPETITION"]).default("STORY"),
  title: z.string().min(1).max(120),
  category: z.string().min(1).max(40),
  difficulty: z.number().int().min(1).max(5),
  points: z.number().int().min(0).max(10000),
  description: z.string().min(1).max(5000),
  story: z.string().max(2000).default(""),
  flag: z.string().min(1).max(200),
  hints: z
    .array(
      z.object({
        content: z.string().min(1),
        cost: z.number().int().min(0).default(0),
      }),
    )
    .default([]),
});

adminRouter.get("/challenges", async (_req, res) => {
  // Never returns flagHash / salt
  res.json(
    await prisma.challenge.findMany({
      select: {
        id: true,
        title: true,
        category: true,
        difficulty: true,
        points: true,
        mode: true,
        published: true,
        levelId: true,
      },
    }),
  );
});

adminRouter.post("/challenges", async (req: AuthedRequest, res) => {
  const p = base.safeParse(req.body);
  if (!p.success)
    return res
      .status(400)
      .json({ error: "Invalid challenge", details: p.error.flatten() });
  const { flag, hints, ...rest } = p.data;
  const salt = newSalt();
  if (
    (rest.mode === "STORY" && !rest.levelId) ||
    (rest.mode === "COMPETITION" && !rest.competitionId)
  )
    return res.status(400).json({ error: "Choose a chapter or competition" });
  const c = await prisma.challenge.create({
    data: {
      ...rest,
      flagSalt: salt,
      flagHash: hashFlag(flag, salt),
      published: false,
      hints: { create: hints.map((h, i) => ({ order: i + 1, ...h })) },
    },
  });
  await audit(req.user!.id, "challenge.create", c.id);
  res.status(201).json({ id: c.id });
});

adminRouter.patch("/challenges/:id", async (req: AuthedRequest, res) => {
  const p = base
    .partial()
    .omit({ hints: true })
    .extend({
      published: z.boolean().optional(),
      mode: z.enum(["STORY", "COMPETITION"]).optional(),
      story: z.string().max(2000).optional(),
    })
    .safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid challenge" });
  const { flag, published, ...rest } = p.data;
  if (published !== undefined && req.user!.role !== "ADMIN")
    return res.status(403).json({ error: "Only admins can publish" });
  const data: Record<string, unknown> = { ...rest };
  if (published !== undefined) data.published = published;
  if (flag) {
    const salt = newSalt();
    data.flagSalt = salt;
    data.flagHash = hashFlag(flag, salt);
  }
  const current = await prisma.challenge.findUnique({
    where: { id: req.params.id },
  });
  if (!current) return res.status(404).json({ error: "Challenge not found" });
  const proposed = { ...current, ...data };
  if (
    (proposed.mode === "STORY" && !proposed.levelId) ||
    (proposed.mode === "COMPETITION" && !proposed.competitionId)
  )
    return res.status(400).json({ error: "Choose a chapter or competition" });
  await prisma.challenge.update({ where: { id: req.params.id }, data });
  await audit(req.user!.id, "challenge.update", req.params.id);
  res.json({ ok: true });
});

adminRouter.delete(
  "/challenges/:id",
  requireRole("ADMIN"),
  async (req: AuthedRequest, res) => {
    await prisma.challenge.update({
      where: { id: req.params.id },
      data: { published: false },
    }); // archive, keep solve history
    await audit(req.user!.id, "challenge.archive", req.params.id);
    res.json({ ok: true });
  },
);

adminRouter.post(
  "/competitions",
  requireRole("ADMIN"),
  async (req: AuthedRequest, res) => {
    const p = z
      .object({
        name: z.string().min(1).max(80),
        startsAt: z.coerce.date(),
        endsAt: z.coerce.date(),
      })
      .safeParse(req.body);
    if (!p.success || p.data.endsAt <= p.data.startsAt)
      return res.status(400).json({ error: "Invalid competition" });
    const c = await prisma.competition.create({ data: p.data });
    await audit(req.user!.id, "competition.create", c.id);
    res.status(201).json(c);
  },
);
