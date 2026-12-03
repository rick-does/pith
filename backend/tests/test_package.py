"""Smoke tests for the packaged app: the pip wheel and the PyInstaller build.

Opt-in (they build both, install dependencies from PyPI into a throwaway venv, and take minutes):
    PITH_TEST_PACKAGE=1 python -m pytest backend/tests/test_package.py
Needs frontend/dist (npm run build). Everything is built in a temp folder; the repo is not written to.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import pytest

pytestmark = pytest.mark.skipif(os.environ.get("PITH_TEST_PACKAGE") != "1", reason="set PITH_TEST_PACKAGE=1")

REPO = Path(__file__).resolve().parents[2]
WIN = sys.platform == "win32"
_IGNORE = shutil.ignore_patterns(".venv", "tests", "__pycache__", "ui", "golden", "*.egg-info")


def _bin(venv: Path, name: str) -> Path:
    return venv / ("Scripts" if WIN else "bin") / (name + (".exe" if WIN else ""))


def _run(*args, **kwargs):
    subprocess.run([str(a) for a in args], check=True, **kwargs)


@pytest.fixture(scope="module")
def work(tmp_path_factory):
    if not (REPO / "frontend" / "dist" / "index.html").exists():
        pytest.fail("frontend/dist is missing: run `npm run build` in frontend/ first")
    root = tmp_path_factory.mktemp("pkg")
    venv = root / "venv"
    _run(sys.executable, "-m", "venv", venv)
    _run(_bin(venv, "python"), "-m", "pip", "install", "-q", "--upgrade", "pip")
    return root, venv


@pytest.fixture(scope="module")
def wheel_venv(work):
    root, venv = work
    src = root / "wheel-src"
    shutil.copytree(REPO / "backend", src / "backend", ignore=_IGNORE)
    shutil.copy(REPO / "pyproject.toml", src)
    shutil.copy(REPO / "README.md", src)
    shutil.copytree(REPO / "frontend" / "dist", src / "backend" / "ui")
    shutil.copytree(REPO / "_golden" / "new-project", src / "backend" / "golden" / "new-project")
    _run(_bin(venv, "python"), "-m", "pip", "wheel", "-q", "--no-deps", "-w", root / "wheels", src)
    [whl] = (root / "wheels").glob("pith_md-*.whl")
    _run(_bin(venv, "python"), "-m", "pip", "install", "-q", whl)
    return venv


@pytest.fixture(scope="module")
def frozen_app(work, wheel_venv):
    root, venv = work
    _run(_bin(venv, "python"), "-m", "pip", "install", "-q", "pyinstaller")
    src = root / "pyi-src"
    shutil.copytree(REPO / "backend", src / "backend", ignore=_IGNORE)
    shutil.copytree(REPO / "frontend" / "dist", src / "frontend" / "dist")
    shutil.copytree(REPO / "_golden", src / "_golden")
    shutil.copy(REPO / "pith.spec", src)
    _run(_bin(venv, "python"), "-m", "PyInstaller", "pith.spec", "--noconfirm",
         "--distpath", root / "dist", "--workpath", root / "build", cwd=src)
    return root / "dist" / "pith" / ("pith.exe" if WIN else "pith")


def _env(home: Path) -> dict:
    home.mkdir(parents=True, exist_ok=True)
    env = {k: v for k, v in os.environ.items() if not k.startswith("PYTHON")}
    env.update(HOME=str(home), USERPROFILE=str(home))
    # `--server` opens the default browser on Windows and macOS; point it at a command that exits at once.
    env["BROWSER"] = sys.executable
    return env


def _get(url: str) -> tuple[int, bytes]:
    try:
        with urllib.request.urlopen(url, timeout=5) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def _post_json(url: str, body: dict) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read())


def _check_running_app(proc: subprocess.Popen, port: int, home: Path):
    base = f"http://127.0.0.1:{port}"
    deadline = time.time() + 90
    while True:
        if proc.poll() is not None:
            pytest.fail(f"app exited with code {proc.returncode}")
        try:
            if _get(f"{base}/health")[0] == 200:
                break
        except OSError:
            pass
        if time.time() > deadline:
            pytest.fail("app did not answer /health within 90s")
        time.sleep(0.5)

    status, index = _get(f"{base}/")
    assert status == 200
    assert b'<div id="root">' in index
    assets = re.findall(rb'(?:src|href)="(/assets/[^"]+)"', index)
    assert assets
    for asset in assets:
        assert _get(base + asset.decode())[0] == 200, asset

    created = _post_json(f"{base}/api/projects/smoke", {"title": "Smoke"})
    md_dir = home / "pith-projects" / created["name"]
    assert (md_dir / "new-project-guide.md").exists()
    assert (md_dir / ".pith" / "tree.yaml").exists()


def _stop(proc: subprocess.Popen):
    if proc.poll() is None:
        if WIN:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True)
        else:
            proc.kill()
    proc.wait(timeout=30)


def test_wheel_install_serves_the_ui_and_seeds_projects(work, wheel_venv, tmp_path):
    root, _ = work
    py = _bin(wheel_venv, "python")
    located = subprocess.run([str(py), "-c", "import backend; print(backend.__file__)"],
                             cwd=root, capture_output=True, text=True, check=True).stdout.strip()
    assert "site-packages" in located
    assert _bin(wheel_venv, "pith").exists()

    home = tmp_path / "home"
    proc = subprocess.Popen([str(py), "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", "8005"],
                            cwd=root, env=_env(home))
    try:
        _check_running_app(proc, 8005, home)
    finally:
        _stop(proc)


def test_pyinstaller_build_serves_the_ui_and_seeds_projects(frozen_app, tmp_path):
    assert frozen_app.exists()
    home = tmp_path / "home"
    proc = subprocess.Popen([str(frozen_app), "--server", "--port", "8006"], cwd=tmp_path, env=_env(home))
    try:
        _check_running_app(proc, 8006, home)
    finally:
        _stop(proc)
