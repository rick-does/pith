# PiTH — Commands

Start everything (installs deps, builds frontend, kills port 8002, starts Vite --watch + uvicorn --reload):
- Windows: `start.bat`
- Mac/Linux: `./start.sh`

Frontend only: `cd frontend && npm run dev`
Backend only: `uvicorn backend.main:app --reload --port 8002`
Build frontend: `cd frontend && npm run build`
Build wheel: `python build_pkg.py && python -m build`

pywebview standalone (dev): `python app.py`

Backend tests: `pip install -r backend/requirements-dev.txt`, then `python -m pytest backend/tests` (runs against a temporary home directory; never touches `~/.pith`). CI runs them, then checks the `/health` and `/api/projects` endpoints.

Package smoke tests (opt-in, several minutes, needs PyPI access and a built `frontend/dist`): `PITH_TEST_PACKAGE=1 python -m pytest backend/tests/test_package.py`. In a temp folder it builds the wheel, installs it in a throwaway venv, builds the PyInstaller app from `pith.spec`, runs each with a temporary home, and checks that `/` and its assets are served and that a new project gets the seeded guide. The repo and `backend/.venv` are not written to. Skipped unless `PITH_TEST_PACKAGE=1`.

Frontend unit tests (Node's built-in runner, no extra dependencies): `cd frontend && npm run test:unit` runs `frontend/unit/*.test.ts`.

Browser tests (Playwright, `frontend/e2e/`): one-time `cd frontend && npm install && npx playwright install chromium`, then `npm run test:e2e` (builds the frontend, then runs the specs) or `npm run test:e2e:only` (skips the build). `e2e/server.mjs` starts its own uvicorn on port 8003 with `HOME`/`USERPROFILE` set to `<tmp>/pith-e2e-home`, wiped at each start, so the dev app on 8002 and `~/.pith` are never touched. It uses `backend/.venv`'s Python if present (override with `PITH_PYTHON`). Not run in CI.

Desktop tests (Playwright against the real pywebview/WebView2 app, `frontend/e2e-desktop/`, Windows only): `cd frontend && npm run test:e2e:desktop`. `e2e-desktop/server.mjs` starts the launcher on port 8004 with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223`, and the specs attach with `connectOverCDP`. A PiTH window opens on screen while they run. Home is isolated by patching `Path.home()` to `<tmp>/pith-e2e-desktop-home` inside Python, not by setting `USERPROFILE`: WebView2 does not open its debugging port when `USERPROFILE` is redirected. Viewer windows opened by tests stay open until the run ends (WebView2 does not let CDP close pages). The server sets `PITH_TEST_SAVE_PATH` to `<home>/saved.html`, which makes the viewer's Save (`POST /api/projects/{project}/{kind}/save`) write there instead of opening the native dialog; the dialog itself is not covered. Not run in CI.
