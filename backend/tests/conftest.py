import os
import shutil
import tempfile
from pathlib import Path

_HOME = Path(tempfile.mkdtemp(prefix="pith-test-home-"))
os.environ["HOME"] = str(_HOME)
os.environ["USERPROFILE"] = str(_HOME)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend import config  # noqa: E402
from backend.main import app  # noqa: E402


@pytest.fixture
def home():
    for name in (".pith", "pith-projects"):
        shutil.rmtree(_HOME / name, ignore_errors=True)
    config._config_cache = None
    config.PROJECTS_META_DIR.mkdir(parents=True, exist_ok=True)
    yield _HOME
    config.FILES_OUTSIDE_MARKDOWNS_DIR = False


@pytest.fixture
def client(home):
    with TestClient(app) as c:
        yield c
