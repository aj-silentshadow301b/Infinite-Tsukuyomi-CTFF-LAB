import { handleApi } from "./api.mjs";
import { importSnapshot } from "./transfer.mjs";
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      if (url.pathname === "/api/internal/import")
        return importSnapshot(request, env);
      if (
        env.DB &&
        (await env.DB.prepare("SELECT id FROM Transfer WHERE id=1").first())
      )
        return handleApi(request, env);
      if (!env.API_ORIGIN)
        return Response.json(
          { error: "Archive API is not configured" },
          { status: 503 },
        );
      const origin = new URL(env.API_ORIGIN);
      if (origin.protocol !== "https:")
        return Response.json({ error: "Invalid API origin" }, { status: 503 });
      const upstream = new URL(url.pathname + url.search, origin);
      const headers = new Headers(request.headers);
      headers.delete("host");
      // Never trust visitor-supplied forwarding chains; the API uses one trusted proxy.
      headers.delete("forwarded");
      headers.set(
        "x-forwarded-for",
        request.headers.get("cf-connecting-ip") || "0.0.0.0",
      );
      headers.set("x-forwarded-proto", "https");
      headers.set(
        "x-requested-with",
        request.headers.get("x-requested-with") || "",
      );
      try {
        const result = await fetch(upstream, {
          method: request.method,
          headers,
          body: ["GET", "HEAD"].includes(request.method)
            ? undefined
            : request.body,
          redirect: "manual",
        });
        const response = new Response(result.body, result);
        response.headers.set("Cache-Control", "no-store");
        return response;
      } catch {
        return Response.json(
          { error: "The archive is waking up. Please retry in a moment." },
          { status: 503 },
        );
      }
    }
    let response = await env.ASSETS.fetch(request);
    if (
      response.status === 404 &&
      request.method === "GET" &&
      request.headers.get("accept")?.includes("text/html")
    )
      response = await env.ASSETS.fetch(
        new Request(new URL("/index.html", url), request),
      );
    response = new Response(response.body, response);
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    response.headers.set(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    response.headers.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
    return response;
  },
};
