from __future__ import annotations

import logging
import os
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path


def _is_wsl() -> bool:
    try:
        return b"microsoft" in Path("/proc/version").read_bytes().lower()
    except OSError:
        return False


def _listening_pids(netstat_output: str, port: int) -> set[int]:
    """PIDs from `netstat -ano` TCP rows listening on exactly this port. A listener's foreign address ends
    in port 0; that is checked instead of the state word, which Windows translates (e.g. ABHÖREN)."""
    pids: set[int] = set()
    for line in netstat_output.splitlines():
        parts = line.split()
        if len(parts) != 5 or parts[0] != "TCP" or parts[2].rsplit(":", 1)[-1] != "0":
            continue
        if parts[1].rsplit(":", 1)[-1] != str(port):
            continue
        try:
            pids.add(int(parts[4]))
        except ValueError:
            pass
    return pids


def _kill_existing(port: int) -> None:
    try:
        if sys.platform == "win32":
            result = subprocess.run(
                ["netstat", "-ano"],
                capture_output=True, text=True, timeout=5,
            )
            pids = _listening_pids(result.stdout, port)
            for pid in pids:
                if pid > 0:
                    subprocess.run(["taskkill", "/F", "/PID", str(pid)],
                                   capture_output=True, timeout=5)
                    subprocess.run(["taskkill", "/F", "/T", "/PID", str(pid)],
                                   capture_output=True, timeout=5)
            if pids:
                for _ in range(10):
                    time.sleep(0.5)
                    check = subprocess.run(
                        ["netstat", "-ano"],
                        capture_output=True, text=True, timeout=5,
                    )
                    if not _listening_pids(check.stdout, port):
                        break
        else:
            result = subprocess.run(
                ["lsof", "-ti", f":{port}"],
                capture_output=True, text=True, timeout=5,
            )
            for pid_str in result.stdout.strip().splitlines():
                try:
                    pid = int(pid_str)
                    if pid > 0:
                        subprocess.run(["kill", "-9", str(pid)],
                                       capture_output=True, timeout=5)
                except ValueError:
                    pass
    except (OSError, ValueError, subprocess.TimeoutExpired):
        pass


def _setup_signals():
    import signal
    def _exit(signum, frame):
        sys.exit(0)
    signal.signal(signal.SIGHUP, _exit)
    signal.signal(signal.SIGTERM, _exit)


def _log_file() -> Path:
    return Path.home() / ".pith" / "pith.log"


def _setup_logging() -> None:
    log = _log_file()
    log.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(
        level=logging.WARNING,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        handlers=[logging.FileHandler(log, encoding="utf-8"), logging.StreamHandler(sys.stderr)],
    )


def _start_server(port: int) -> tuple[threading.Thread, list[str]]:
    """Run uvicorn on a daemon thread, bound to 127.0.0.1 only. Startup errors are collected in the returned list."""
    errors: list[str] = []

    def run():
        try:
            import uvicorn
            uvicorn.run("backend.main:app", host="127.0.0.1", port=port, log_level="warning", log_config=None)
        except BaseException as e:  # uvicorn raises SystemExit when startup fails
            errors.append(repr(e))
            logging.getLogger("pith").error("Server stopped: %r", e)

    thread = threading.Thread(target=run, daemon=True)
    thread.start()
    return thread, errors


def _wait_for_server(url: str, thread: threading.Thread, errors: list[str], timeout: float = 30.0) -> str | None:
    """None once /health answers; otherwise a description of why the server did not come up."""
    import urllib.request
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if not thread.is_alive():
            return errors[-1] if errors else "the server stopped during startup"
        try:
            with urllib.request.urlopen(f"{url}/health", timeout=2) as r:
                if r.status == 200:
                    return None
        except OSError:
            pass
        time.sleep(0.2)
    return f"the server did not respond within {timeout:.0f} seconds"


def _fail(message: str, use_webview: bool) -> None:
    text = f"PiTH could not start: {message}. Details are in {_log_file()}"
    logging.getLogger("pith").error(text)
    if use_webview:
        import html
        import webview
        webview.create_window(
            "PiTH",
            html=f"<p style='font-family:system-ui,sans-serif;padding:24px'>{html.escape(text)}</p>",
            width=640, height=240,
        )
        webview.start()
    sys.exit(1)


def main():
    # Windowed (console=False) PyInstaller builds have no stdout/stderr; uvicorn's logging and print() need them.
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w")
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w")
    if sys.platform != "win32":
        _setup_signals()
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--server", action="store_true", help="Force headless/browser mode")
    parser.add_argument("--port", type=int, default=5000, help="Port to listen on (default: 5000)")
    args = parser.parse_args()

    port = args.port
    _setup_logging()
    _kill_existing(port)

    wsl = _is_wsl()
    pure_linux = sys.platform == "linux" and not wsl
    use_webview = not args.server and sys.platform in ("win32", "darwin")
    url = f"http://127.0.0.1:{port}"

    server_thread, errors = _start_server(port)
    error = _wait_for_server(url, server_thread, errors)
    if error:
        _fail(error, use_webview)
        return

    if use_webview:
        import webview
        webview.create_window("PiTH", url, width=1400, height=900)
        webview.start()
    else:
        print(f"PiTH running at {url}", flush=True)
        if pure_linux:
            print(f"Open your browser to {url}", flush=True)
            print(f"Remote access: ssh -L {port}:localhost:{port} <user>@<host>", flush=True)
        if wsl:
            subprocess.Popen(["cmd.exe", "/c", "start", url])
        elif not pure_linux:  # --server on Windows/Mac
            webbrowser.open(url)
        server_thread.join()


if __name__ == "__main__":
    main()
