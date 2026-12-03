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
cpSync("cloudflare/_worker.js", "dist/_worker.js");
cpSync("cloudflare/_routes.json", "dist/_routes.json");
