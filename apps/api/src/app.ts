import "express-async-errors";
import express from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { env } from "./env";
import { authRouter } from "./auth";
import { gameRouter } from "./game";
import { teamsRouter } from "./teams";
import { adminRouter } from "./admin";

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet());
if (process.env.LAB_TRANSFER_MODE === "read-only") {
  app.use((req, res) => {
    if (req.path === "/api/v1/health") return res.json({ ok: true, retired: true });
    return res.status(410).json({ error: "This API has moved to https://infinite-tsukuyomi-2bl.pages.dev" });
  });
}
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());
app.use(
  rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

// CSRF defence in depth (on top of SameSite cookies): state-changing requests must carry a custom header,
// which cross-site forms cannot send and CORS blocks for other origins.
app.use((req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (req.get("origin") && req.get("origin") !== env.CLIENT_ORIGIN)
    return res.status(403).json({ error: "Origin not allowed" });
  if (req.get("x-requested-with") !== "tsukuyomi")
    return res.status(403).json({ error: "Forbidden" });
  next();
});

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  message: { error: "Too many attempts" },
});
app.get("/api/v1/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});
app.use("/api/v1/auth", authLimiter, authRouter);
app.use("/api/v1/teams", teamsRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1", gameRouter);

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    )
      return res.status(409).json({ error: "This record already exists" });
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2025"
    )
      return res.status(404).json({ error: "Record not found" });
    if (err instanceof SyntaxError)
      return res.status(400).json({ error: "Invalid JSON" });
    console.error(err instanceof Error ? err.message : "error"); // never log request bodies (flags, passwords)
    res.status(500).json({ error: "Internal error" });
  },
);
