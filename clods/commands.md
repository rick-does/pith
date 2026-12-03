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

Browser tests (Playwright, `frontend/e2e/`): one-time `cd frontend && npm install && npx playwright install chromium`, then `npm run test:e2e` (builds the frontend, then runs the specs) or `npm run test:e2e:only` (skips the build). `e2e/server.mjs` starts its own uvicorn on port 8003 with `HOME`/`USERPROFILE` set to `<tmp>/pith-e2e-home`, wiped at each start, so the dev app on 8002 and `~/.pith` are never touched. It uses `backend/.venv`'s Python if present (override with `PITH_PYTHON`). Not run in CI.
