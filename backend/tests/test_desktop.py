import sys
import types

import pytest

from backend import launcher


class FakeWindow:
    def __init__(self, dialog_result=None):
        self.dialog_result = dialog_result
        self.dialog_calls = []

    def create_file_dialog(self, dialog_type, save_filename=None):
        self.dialog_calls.append((dialog_type, save_filename))
        return self.dialog_result


@pytest.fixture
def fake_webview(monkeypatch):
    mod = types.ModuleType("webview")
    mod.windows = []
    mod.created = []
    mod.FileDialog = types.SimpleNamespace(SAVE="save")
    mod.active_window = lambda: mod.windows[-1] if mod.windows else None

    def create_window(title, url, **kwargs):
        mod.created.append((title, url, kwargs))

    mod.create_window = create_window
    monkeypatch.setitem(sys.modules, "webview", mod)
    return mod


@pytest.fixture
def project(client, tmp_path):
    md = tmp_path / "desk"
    md.mkdir()
    (md / "a.md").write_text("# Alpha\n\nBody text.\n", encoding="utf-8")
    assert client.post("/api/projects/desk", json={"markdowns_dir": str(md), "title": "Desk"}).status_code == 200
    client.get("/api/projects/desk/orphans")
    return "desk"


@pytest.mark.parametrize("kind,title", [("export", "Export Preview"), ("report", "Scan Project")])
def test_window_opens_viewer(client, project, fake_webview, kind, title):
    fake_webview.windows.append(FakeWindow())
    r = client.post(f"/api/projects/{project}/{kind}/window")
    assert r.status_code == 200
    assert r.json() == {"status": "opened"}
    [(win_title, url, kwargs)] = fake_webview.created
    assert win_title == f"PiTH — {title}"
    assert url.endswith(f"/api/projects/{project}/{kind}/viewer")
    assert kwargs == {"width": 1100, "height": 850}


@pytest.mark.parametrize("kind", ["export", "report"])
def test_window_and_save_409_without_desktop_windows(client, project, fake_webview, kind):
    assert client.post(f"/api/projects/{project}/{kind}/window").status_code == 409
    assert client.post(f"/api/projects/{project}/{kind}/save").status_code == 409
    assert fake_webview.created == []


def test_window_and_save_409_without_pywebview(client, project, monkeypatch):
    monkeypatch.setitem(sys.modules, "webview", None)
    assert client.post(f"/api/projects/{project}/export/window").status_code == 409
    assert client.post(f"/api/projects/{project}/export/save").status_code == 409


def test_viewer_rejects_unknown_kind_and_project(client, project, fake_webview):
    fake_webview.windows.append(FakeWindow())
    assert client.post(f"/api/projects/{project}/bogus/window").status_code == 404
    assert client.get(f"/api/projects/{project}/bogus/viewer").status_code == 404
    assert client.post(f"/api/projects/{project}/bogus/save").status_code == 404
    assert client.post("/api/projects/nope/export/window").status_code == 404
    assert client.get("/api/projects/nope/export/viewer").status_code == 404
    assert client.post("/api/projects/nope/export/save").status_code == 404
    assert fake_webview.created == []


@pytest.mark.parametrize("kind,title", [("export", "Export Preview"), ("report", "Scan Project")])
def test_viewer_page(client, project, kind, title):
    r = client.get(f"/api/projects/{project}/{kind}/viewer")
    assert r.status_code == 200
    assert f"<title>{title}</title>" in r.text
    assert '<iframe id="content" src="html"' in r.text
    assert 'id="save"' in r.text and 'id="print"' in r.text


@pytest.mark.parametrize("kind,suffix", [("export", ".html"), ("report", "-report.html")])
@pytest.mark.parametrize("as_list", [False, True])
def test_save_writes_rendered_html(client, project, fake_webview, tmp_path, kind, suffix, as_list):
    target = tmp_path / "out" / f"saved{suffix}"
    target.parent.mkdir(exist_ok=True)
    win = FakeWindow(dialog_result=[str(target)] if as_list else str(target))
    fake_webview.windows.append(win)
    r = client.post(f"/api/projects/{project}/{kind}/save")
    assert r.status_code == 200
    assert r.json() == {"status": "saved", "path": str(target)}
    assert win.dialog_calls == [("save", f"{project}{suffix}")]
    expected = client.get(f"/api/projects/{project}/{kind}/html").text
    assert target.read_text(encoding="utf-8") == expected


@pytest.mark.parametrize("result", [None, "", []])
def test_save_cancelled_writes_nothing(client, project, fake_webview, tmp_path, result):
    fake_webview.windows.append(FakeWindow(dialog_result=result))
    r = client.post(f"/api/projects/{project}/export/save")
    assert r.json() == {"status": "cancelled"}
    assert not (tmp_path / "out").exists()


def test_save_test_path_skips_dialog(client, project, fake_webview, tmp_path, monkeypatch):
    target = tmp_path / "override.html"
    monkeypatch.setenv("PITH_TEST_SAVE_PATH", str(target))
    win = FakeWindow(dialog_result=str(tmp_path / "dialog.html"))
    fake_webview.windows.append(win)
    r = client.post(f"/api/projects/{project}/export/save")
    assert r.json() == {"status": "saved", "path": str(target)}
    assert win.dialog_calls == []
    assert target.read_text(encoding="utf-8") == client.get(f"/api/projects/{project}/export/html").text


def test_save_uses_active_window(client, project, fake_webview, tmp_path):
    target = tmp_path / "active.html"
    main, viewer = FakeWindow(), FakeWindow(dialog_result=str(target))
    fake_webview.windows.extend([viewer, main])
    fake_webview.active_window = lambda: viewer
    assert client.post(f"/api/projects/{project}/export/save").json()["status"] == "saved"
    assert main.dialog_calls == [] and len(viewer.dialog_calls) == 1


def test_save_falls_back_to_last_window(client, project, fake_webview, tmp_path):
    target = tmp_path / "last.html"
    first, last = FakeWindow(), FakeWindow(dialog_result=str(target))
    fake_webview.windows.extend([first, last])
    fake_webview.active_window = lambda: None
    assert client.post(f"/api/projects/{project}/export/save").json()["status"] == "saved"
    assert first.dialog_calls == [] and len(last.dialog_calls) == 1


class LaunchRecorder:
    def __init__(self):
        self.servers = []
        self.joined = 0
        self.browsers = []
        self.popen = []
        self.killed = []
        self.startup_error = None


@pytest.fixture
def launch(monkeypatch, fake_webview):
    rec = LaunchRecorder()

    class FakeThread:
        def join(self):
            rec.joined += 1

    def start_server(port):
        rec.servers.append(port)
        return FakeThread(), []

    fake_webview.started = False

    def start():
        fake_webview.started = True

    def create_window(title, url=None, **kwargs):
        fake_webview.created.append((title, url, kwargs))

    fake_webview.start = start
    fake_webview.create_window = create_window
    monkeypatch.setattr(launcher, "_setup_logging", lambda: None)
    monkeypatch.setattr(launcher, "_start_server", start_server)
    monkeypatch.setattr(launcher, "_wait_for_server", lambda url, thread, errors: rec.startup_error)
    monkeypatch.setattr(launcher, "_kill_existing", rec.killed.append)
    monkeypatch.setattr(launcher, "_setup_signals", lambda: None)
    monkeypatch.setattr(launcher.webbrowser, "open", rec.browsers.append)
    monkeypatch.setattr(launcher.subprocess, "Popen", lambda cmd: rec.popen.append(cmd))

    def run(platform, *argv, wsl=False, startup_error=None):
        rec.startup_error = startup_error
        monkeypatch.setattr(launcher.sys, "platform", platform)
        monkeypatch.setattr(launcher.sys, "argv", ["pith", *argv])
        monkeypatch.setattr(launcher, "_is_wsl", lambda: wsl)
        launcher.main()
        return rec

    return run


@pytest.mark.parametrize("platform", ["win32", "darwin"])
def test_launcher_opens_desktop_window(launch, fake_webview, platform):
    rec = launch(platform, "--port", "5123")
    assert rec.killed == [5123]
    assert rec.servers == [5123]
    assert fake_webview.created == [("PiTH", "http://127.0.0.1:5123", {"width": 1400, "height": 900})]
    assert fake_webview.started
    assert rec.browsers == [] and rec.popen == []


@pytest.mark.parametrize("platform", ["win32", "darwin"])
def test_launcher_server_flag_opens_browser(launch, fake_webview, platform):
    rec = launch(platform, "--server", "--port", "5124")
    assert fake_webview.created == [] and not fake_webview.started
    assert rec.browsers == ["http://127.0.0.1:5124"]
    assert rec.popen == []
    assert rec.joined == 1


def test_launcher_linux_uses_browser_mode(launch, fake_webview, capsys):
    rec = launch("linux")
    assert fake_webview.created == []
    assert rec.browsers == [] and rec.popen == []
    out = capsys.readouterr().out
    assert "Open your browser to http://127.0.0.1:5000" in out


@pytest.mark.parametrize("platform", ["win32", "darwin"])
def test_launcher_shows_startup_failure_in_a_window(launch, fake_webview, platform):
    with pytest.raises(SystemExit) as exc:
        launch(platform, startup_error="address already in use")
    assert exc.value.code == 1
    [(title, url, kwargs)] = fake_webview.created
    assert url is None
    assert "PiTH could not start: address already in use" in kwargs["html"]
    assert fake_webview.started


@pytest.mark.parametrize("platform,wsl", [("linux", False), ("linux", True), ("win32", False)])
def test_launcher_startup_failure_in_server_mode_exits_nonzero(launch, fake_webview, platform, wsl, caplog):
    with pytest.raises(SystemExit) as exc:
        launch(platform, "--server", wsl=wsl, startup_error="boom")
    assert exc.value.code == 1
    assert fake_webview.created == []
    assert "PiTH could not start: boom" in caplog.text


@pytest.fixture
def fake_uvicorn(monkeypatch):
    mod = types.ModuleType("uvicorn")
    mod.calls = []
    mod.raise_exc = None

    def run(app, **kwargs):
        mod.calls.append((app, kwargs))
        if mod.raise_exc:
            raise mod.raise_exc

    mod.run = run
    monkeypatch.setitem(sys.modules, "uvicorn", mod)
    return mod


def test_server_binds_to_localhost_only(fake_uvicorn):
    thread, errors = launcher._start_server(5300)
    thread.join(5)
    [(app, kwargs)] = fake_uvicorn.calls
    assert app == "backend.main:app"
    assert kwargs["host"] == "127.0.0.1"
    assert kwargs["port"] == 5300
    assert kwargs["log_config"] is None
    assert errors == []


def test_server_startup_exit_is_recorded(fake_uvicorn):
    fake_uvicorn.raise_exc = SystemExit(3)
    thread, errors = launcher._start_server(5301)
    thread.join(5)
    assert errors == ["SystemExit(3)"]


def _health_server():
    import http.server
    import threading

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/health" else 404)
            self.end_headers()

        def log_message(self, *args):
            pass

    srv = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def test_wait_for_server_returns_none_once_healthy():
    import threading
    srv = _health_server()
    alive = threading.Event()
    t = threading.Thread(target=alive.wait, daemon=True)
    t.start()
    try:
        assert launcher._wait_for_server(f"http://127.0.0.1:{srv.server_port}", t, [], timeout=5) is None
    finally:
        alive.set()
        srv.shutdown()


def test_wait_for_server_reports_a_dead_server_thread():
    import threading
    t = threading.Thread(target=lambda: None)
    t.start()
    t.join()
    assert launcher._wait_for_server("http://127.0.0.1:9", t, ["SystemExit(1)"], timeout=5) == "SystemExit(1)"
    assert launcher._wait_for_server("http://127.0.0.1:9", t, [], timeout=5) == "the server stopped during startup"


def test_wait_for_server_times_out():
    import threading
    stop = threading.Event()
    t = threading.Thread(target=stop.wait, daemon=True)
    t.start()
    try:
        assert launcher._wait_for_server("http://127.0.0.1:9", t, [], timeout=1) == \
            "the server did not respond within 1 seconds"
    finally:
        stop.set()


NETSTAT = """
Active Connections

  Proto  Local Address          Foreign Address        State           PID
  TCP    0.0.0.0:5000           0.0.0.0:0              LISTENING       111
  TCP    0.0.0.0:50001          0.0.0.0:0              LISTENING       222
  TCP    127.0.0.1:15000        0.0.0.0:0              LISTENING       333
  TCP    127.0.0.1:6000         127.0.0.1:5000         ESTABLISHED     444
  TCP    127.0.0.1:5000         127.0.0.1:6000         ESTABLISHED     111
  TCP    [::]:5000              [::]:0                 LISTENING       555
  TCP    [::]:500               [::]:0                 LISTENING       666
  UDP    0.0.0.0:5000           *:*                                    777
"""


def test_listening_pids_match_the_exact_local_port():
    assert launcher._listening_pids(NETSTAT, 5000) == {111, 555}
    assert launcher._listening_pids(NETSTAT, 500) == {666}
    assert launcher._listening_pids(NETSTAT, 50001) == {222}
    assert launcher._listening_pids(NETSTAT, 6000) == set()
    assert launcher._listening_pids("", 5000) == set()


def test_listening_pids_work_on_translated_netstat():
    german = """
Aktive Verbindungen

  Proto  Lokale Adresse         Remoteadresse          Status           PID
  TCP    0.0.0.0:5000           0.0.0.0:0              ABHÖREN          888
  TCP    127.0.0.1:5000         127.0.0.1:6000         HERGESTELLT      111
"""
    assert launcher._listening_pids(german, 5000) == {888}


def test_kill_existing_kills_only_the_port_owner(monkeypatch):
    calls = []
    outputs = iter([NETSTAT, ""])

    def fake_run(cmd, **kwargs):
        calls.append(cmd)
        if cmd[0] == "netstat":
            return types.SimpleNamespace(stdout=next(outputs))
        return types.SimpleNamespace(stdout="")

    monkeypatch.setattr(launcher.sys, "platform", "win32")
    monkeypatch.setattr(launcher.subprocess, "run", fake_run)
    monkeypatch.setattr(launcher.time, "sleep", lambda s: None)
    launcher._kill_existing(5000)
    killed = {c[-1] for c in calls if c[0] == "taskkill"}
    assert killed == {"111", "555"}


def test_launcher_wsl_opens_windows_browser(launch, fake_webview):
    rec = launch("linux", wsl=True)
    assert fake_webview.created == []
    assert rec.popen == [["cmd.exe", "/c", "start", "http://127.0.0.1:5000"]]
    assert rec.browsers == []
