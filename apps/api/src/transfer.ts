import type { Request, Response, NextFunction } from "express";
import { timingSafeEqual, createHash } from "node:crypto";
import { prisma } from "./db";
const tables = [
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
const destination =
  "https://infinite-tsukuyomi-2bl.pages.dev/api/internal/import";
const hash = (value: string) => createHash("sha256").update(value).digest();
export async function migrationMode(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (process.env.LAB_TRANSFER_MODE !== "read-only") return next();
  if (
    req.method === "POST" &&
    req.path === "/api/internal/transfer" &&
    process.env.LAB_TRANSFER_KEY &&
    timingSafeEqual(
      hash(req.get("authorization") ?? ""),
      hash("Bearer " + process.env.LAB_TRANSFER_KEY),
    )
  ) {
    const data = await prisma.$transaction(
      async (tx) => {
        const snapshot: Record<string, unknown[]> = {};
        for (const table of tables)
          snapshot[table] = await tx.$queryRawUnsafe(
            'SELECT * FROM "' + table + '" ORDER BY id',
          );
        return snapshot;
      },
      { isolationLevel: "RepeatableRead", timeout: 60000 },
    );
    const r = await fetch(destination, {
      method: "POST",
      redirect: "error",
      headers: {
        authorization: "Bearer " + process.env.LAB_TRANSFER_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!r.ok)
      return res
        .status(502)
        .json({ error: "Import failed", upstream: r.status });
    const result = (await r.json()) as {
      ok: boolean;
      digest: string;
      counts: unknown;
    };
    return res.json({
      ok: result.ok,
      digest: result.digest,
      counts: result.counts,
    });
  }
  if (req.path === "/api/v1/health" && req.method === "GET")
    return res.json({ ok: true, readOnly: true });
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method))
    return res
      .status(503)
      .set("Retry-After", "30")
      .json({ error: "Moving the archive. Please retry shortly." });
  next();
}
