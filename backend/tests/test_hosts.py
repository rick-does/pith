import pytest
from fastapi.testclient import TestClient

from backend.main import app


@pytest.mark.parametrize("host", ["127.0.0.1", "127.0.0.1:5000", "localhost", "localhost:8002"])
def test_loopback_hosts_are_answered(home, host):
    with TestClient(app) as c:
        assert c.get("/health", headers={"host": host}).status_code == 200


@pytest.mark.parametrize("host", ["evil.example.com", "evil.example.com:5000", "192.168.1.20:5000", "0.0.0.0:5000"])
def test_other_hosts_are_refused(home, host):
    with TestClient(app) as c:
        r = c.get("/api/projects", headers={"host": host})
        assert r.status_code == 400
        assert r.text == "Invalid host header"
