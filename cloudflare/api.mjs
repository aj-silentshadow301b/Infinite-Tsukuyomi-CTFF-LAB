import { database, fail, json, limited } from "./core.mjs";
import { account, player } from "./accounts.mjs";
import { admin } from "./admin.mjs";
import { game } from "./game.mjs";
import { teams } from "./teams.mjs";
export async function handleApi(request, env) {
  try {
    const url = new URL(request.url),
      method = request.method;
    if (!url.pathname.startsWith("/api/v1/")) fail(404, "Not found");
    const parts = url.pathname.slice(8).split("/").filter(Boolean);
    const db = database(env.DB);
    if (method === "GET" && parts.join("/") === "health") {
      await db.first("SELECT 1 FROM User LIMIT 1");
      return json({ ok: true, backend: "cloudflare" });
    }
    const ip = request.headers.get("CF-Connecting-IP") ?? "local";
    await limited(db, "ip:" + ip, 60, 120);
    let body = {};
    if (method !== "GET") {
      const origin = request.headers.get("Origin");
      if (
        (origin && origin !== url.origin) ||
        request.headers.get("X-Requested-With") !== "tsukuyomi"
      )
        fail(403, "Forbidden");
      const raw = await request.text();
      if (raw.length > 20480) fail(413, "Request too large");
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          fail(400, "Invalid JSON");
        }
        if (!body || typeof body !== "object" || Array.isArray(body))
          fail(400, "Invalid input");
      }
    }
    if (parts[0] === "auth") {
      await limited(db, "auth:" + ip, 900, 20);
      return await account(db, env, request, parts[1], body);
    }
    const user = await player(db, request);
    if (parts[0] === "admin") return await admin(db, user, method, parts, body);
    if (parts[0] === "teams") return await teams(db, user, method, parts, body);
    return await game(db, user, method, parts, url, body);
  } catch (e) {
    if (e.status) return json({ error: e.message }, e.status);
    if (/UNIQUE constraint/i.test(e.message))
      return json({ error: "This record already exists" }, 409);
    if (/FOREIGN KEY constraint/i.test(e.message))
      return json({ error: "Referenced record unavailable" }, 400);
    return json({ error: "Internal error" }, 500);
  }
}
