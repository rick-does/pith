// Starts the real PiTH desktop app (pywebview + WebView2) for Playwright, Windows only.
// Path.home() points at a throwaway folder so tests never touch the real ~/.pith or ~/pith-projects.
// It is patched inside Python instead of setting USERPROFILE, because WebView2 does not open its
// remote-debugging port when USERPROFILE is redirected.
// WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS opens a CDP port that Playwright attaches to.
// PITH_TEST_SAVE_PATH makes the viewer's Save write to <home>/saved.html instead of opening the native dialog.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (process.platform !== "win32") throw new Error("Desktop e2e tests drive WebView2 and run on Windows only");

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const home = process.env.PITH_E2E_HOME;
const port = process.env.PITH_E2E_PORT;
const cdpPort = process.env.PITH_E2E_CDP_PORT;
if (!home || !port || !cdpPort) throw new Error("PITH_E2E_HOME, PITH_E2E_PORT and PITH_E2E_CDP_PORT must be set");

if (!fs.existsSync(path.join(repo, "frontend", "dist", "index.html"))) {
  throw new Error("frontend/dist is missing: run `npm run build` first (npm run test:e2e:desktop does this)");
}

fs.rmSync(home, { recursive: true, force: true });
fs.mkdirSync(home, { recursive: true });

const venvPython = path.join(repo, "backend", ".venv", "Scripts", "python.exe");
const python = process.env.PITH_PYTHON ?? (fs.existsSync(venvPython) ? venvPython : "python");

const launch = [
  "import pathlib, sys",
  "home = pathlib.Path(sys.argv[1])",
  "pathlib.Path.home = classmethod(lambda cls: cls(home))",
  "sys.argv = ['pith', '--port', sys.argv[2]]",
  "from backend.launcher import main",
  "main()",
].join("\n");

const child = spawn(python, ["-c", launch, home, port], {
  cwd: repo,
  env: {
    ...process.env,
    PITH_TEST_SAVE_PATH: path.join(home, "saved.html"),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${Number(cdpPort)}`,
  },
  stdio: "inherit",
});

const stop = () => { child.kill(); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);
child.on("exit", (code) => process.exit(code ?? 0));
