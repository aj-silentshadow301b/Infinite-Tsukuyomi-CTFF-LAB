import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "./db";
import { env } from "./env";

export interface AuthedRequest extends Request {
  user?: { id: string; role: string };
}
const COOKIE = "tsk_session";
const cookieOpts = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.NODE_ENV === "production",
  maxAge: 7 * 86400_000,
};

export async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const payload = jwt.verify(req.cookies?.[COOKIE], env.JWT_SECRET) as {
      sub: string;
    };
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw new Error("no user");
    req.user = { id: user.id, role: user.role };
    next();
  } catch {
    res.status(401).json({ error: "Unauthorized" });
  }
}
export const requireRole =
  (...roles: string[]) =>
  (req: AuthedRequest, res: Response, next: NextFunction) =>
    req.user && roles.includes(req.user.role)
      ? next()
      : res.status(403).json({ error: "Forbidden" });

const registerSchema = z.object({
  email: z.string().email().max(200),
  username: z.string().regex(/^[a-zA-Z0-9_]{3,24}$/),
  password: z
    .string()
    .min(10)
    .max(72)
    .refine((v) => Buffer.byteLength(v, "utf8") <= 72),
});
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(72),
});

export const authRouter = Router();

authRouter.post("/register", async (req, res) => {
  const p = registerSchema.safeParse(req.body);
  if (!p.success)
    return res
      .status(400)
      .json({
        error: "Invalid input (username 3-24 chars, password 10+ chars)",
      });
  const exists = await prisma.user.findFirst({
    where: {
      OR: [
        { email: p.data.email.toLowerCase() },
        { username: p.data.username },
      ],
    },
  });
  if (exists) return res.status(409).json({ error: "Account already exists" });
  const user = await prisma.user.create({
    data: {
      email: p.data.email.toLowerCase(),
      username: p.data.username,
      passwordHash: await bcrypt.hash(p.data.password, 12),
    },
  });
  res.cookie(
    COOKIE,
    jwt.sign({ sub: user.id }, env.JWT_SECRET, { expiresIn: "7d" }),
    cookieOpts,
  );
  res
    .status(201)
    .json({
      id: user.id,
      username: user.username,
      designation: user.designation,
    });
});

authRouter.post("/login", async (req, res) => {
  const p = loginSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid credentials" });
  const user = await prisma.user.findUnique({
    where: { email: p.data.email.toLowerCase() },
  });
  const ok = user
    ? await bcrypt.compare(p.data.password, user.passwordHash)
    : false;
  if (!user || !ok)
    return res.status(401).json({ error: "Invalid credentials" });
  res.cookie(
    COOKIE,
    jwt.sign({ sub: user.id }, env.JWT_SECRET, { expiresIn: "7d" }),
    cookieOpts,
  );
  res.json({
    id: user.id,
    username: user.username,
    designation: user.designation,
  });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE, { ...cookieOpts, maxAge: undefined });
  res.json({ ok: true });
});
