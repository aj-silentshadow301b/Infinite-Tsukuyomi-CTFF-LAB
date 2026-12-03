import { Router } from "express";
import { randomBytes } from "crypto";
import { z } from "zod";
import { prisma } from "./db";
import { AuthedRequest, requireAuth } from "./auth";

export const teamsRouter = Router();
teamsRouter.use(requireAuth);

teamsRouter.post("/", async (req: AuthedRequest, res) => {
  const p = z.object({ name: z.string().min(3).max(32) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid team name" });
  const userId = req.user!.id;
  if (await prisma.teamMember.findUnique({ where: { userId } }))
    return res.status(409).json({ error: "Already in a team" });
  if (await prisma.team.findUnique({ where: { name: p.data.name } }))
    return res.status(409).json({ error: "Team name taken" });
  const team = await prisma.team.create({
    data: {
      name: p.data.name,
      leaderId: userId,
      members: { create: { userId } },
    },
  });
  res.status(201).json({ id: team.id, name: team.name });
});

teamsRouter.get("/:id", async (req: AuthedRequest, res) => {
  const member = await prisma.teamMember.findUnique({
    where: { userId: req.user!.id },
  });
  if (!member || member.teamId !== req.params.id)
    return res.status(403).json({ error: "Forbidden" });
  const team = await prisma.team.findUnique({
    where: { id: req.params.id },
    include: { members: { include: { user: { select: { username: true } } } } },
  });
  res.json({
    id: team!.id,
    name: team!.name,
    leaderId: team!.leaderId,
    members: team!.members.map((m) => ({
      userId: m.userId,
      username: m.user.username,
    })),
  });
});

// Single-use invite codes that expire after 24 hours; only the leader can create them
teamsRouter.post("/:id/invite", async (req: AuthedRequest, res) => {
  const team = await prisma.team.findUnique({ where: { id: req.params.id } });
  if (!team || team.leaderId !== req.user!.id)
    return res.status(403).json({ error: "Forbidden" });
  const code = randomBytes(6).toString("hex");
  await prisma.team.update({
    where: { id: team.id },
    data: { inviteCode: code, inviteExpires: new Date(Date.now() + 86400_000) },
  });
  res.json({ code, expiresInHours: 24 });
});

teamsRouter.post("/join", async (req: AuthedRequest, res) => {
  const p = z.object({ code: z.string().min(6).max(32) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid code" });
  const userId = req.user!.id;
  if (await prisma.teamMember.findUnique({ where: { userId } }))
    return res.status(409).json({ error: "Already in a team" });
  const team = await prisma.team.findUnique({
    where: { inviteCode: p.data.code },
  });
  if (!team || !team.inviteExpires || team.inviteExpires < new Date())
    return res.status(400).json({ error: "Invalid or expired code" });
  const joined = await prisma.$transaction(async (tx) => {
    const claimed = await tx.team.updateMany({
      where: {
        id: team.id,
        inviteCode: p.data.code,
        inviteExpires: { gt: new Date() },
      },
      data: { inviteCode: null, inviteExpires: null },
    });
    if (claimed.count !== 1) return false;
    await tx.teamMember.create({ data: { userId, teamId: team.id } });
    return true;
  });
  if (!joined)
    return res.status(409).json({ error: "Invite already used or expired" });
  res.json({ id: team.id, name: team.name });
});
