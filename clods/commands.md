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
