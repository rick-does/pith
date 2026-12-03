// Starts the PiTH backend for Playwright with HOME pointed at a throwaway folder,
// so tests never read or write the real ~/.pith or ~/pith-projects.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const home = process.env.PITH_E2E_HOME;
const port = process.env.PITH_E2E_PORT ?? "8003";
if (!home) throw new Error("PITH_E2E_HOME is not set");

if (!fs.existsSync(path.join(repo, "frontend", "dist", "index.html"))) {
  throw new Error("frontend/dist is missing: run `npm run build` first (npm run test:e2e does this)");
}

fs.rmSync(home, { recursive: true, force: true });
fs.mkdirSync(home, { recursive: true });

const venvPython = process.platform === "win32"
  ? path.join(repo, "backend", ".venv", "Scripts", "python.exe")
  : path.join(repo, "backend", ".venv", "bin", "python");
const python = process.env.PITH_PYTHON ?? (fs.existsSync(venvPython) ? venvPython : "python");

const child = spawn(python, ["-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", port], {
  cwd: repo,
  env: { ...process.env, HOME: home, USERPROFILE: home },
  stdio: "inherit",
});

const stop = () => { child.kill(); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);
child.on("exit", (code) => process.exit(code ?? 0));
