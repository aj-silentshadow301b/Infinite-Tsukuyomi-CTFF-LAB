import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync } from "node:fs";
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
execFileSync(npm, ["--prefix", "apps/web", "ci", "--include=dev"], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
execFileSync(npm, ["--prefix", "apps/web", "run", "build"], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
mkdirSync("dist", { recursive: true });
cpSync("apps/web/dist", "dist", { recursive: true });
const { build } = await import("../apps/web/node_modules/esbuild/lib/main.js");
await build({
  entryPoints: ["cloudflare/_worker.js"],
  bundle: true,
  format: "esm",
  platform: "browser",
  outfile: "dist/_worker.js",
});
cpSync("cloudflare/_routes.json", "dist/_routes.json");
cpSync("cloudflare/_headers", "dist/_headers");
