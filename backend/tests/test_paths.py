from urllib.parse import quote

import pytest


def _q(path: str) -> str:
    return quote(path, safe="")


@pytest.fixture
def layout(client, tmp_path):
    md = tmp_path / "docs"
    md.mkdir()
    (md / "a.md").write_text("# Alpha\n\nSee [b](b.md).\n", encoding="utf-8")
    (md / "b.md").write_text("# Beta\n", encoding="utf-8")
    secret = tmp_path / "secret.md"
    secret.write_text("# Secret\n\ntop secret text\n", encoding="utf-8")
    assert client.post("/api/projects/p", json={"markdowns_dir": str(md), "title": "P"}).status_code == 200
    return md, secret


OUTSIDE = ["../../secret.md", "../../docs/../secret.md"]


def _outside_paths(secret):
    return OUTSIDE + [str(secret), secret.as_posix()]


@pytest.mark.parametrize("which", range(4))
def test_markdown_read_write_delete_refuse_outside_paths(client, layout, which):
    _, secret = layout
    p = _q(_outside_paths(secret)[which])
    r = client.get(f"/api/projects/p/markdown/{p}")
    assert r.status_code == 403
    assert "top secret" not in r.text
    assert client.put(f"/api/projects/p/markdown/{p}", json={"content": "overwritten"}).status_code == 403
    assert client.delete(f"/api/projects/p/markdown/{p}").status_code == 403
    assert secret.read_text(encoding="utf-8") == "# Secret\n\ntop secret text\n"


@pytest.mark.parametrize("route", [
    "html/{p}", "frontmatter/{p}", "stats/{p}", "structure/{p}", "issues/{p}",
    "links/validate/{p}", "links/incoming/{p}",
])
def test_read_routes_refuse_outside_paths(client, layout, route):
    r = client.get("/api/projects/p/" + route.format(p=_q("../../secret.md")))
    assert r.status_code == 403
    assert "top secret" not in r.text


@pytest.mark.parametrize("route", ["archive-markdown/{p}", "template/apply/{p}", "template/from-file/{p}"])
def test_write_routes_refuse_outside_paths(client, layout, route):
    _, secret = layout
    client.put("/api/projects/p/templates", json={"enabled": True})
    r = client.post("/api/projects/p/" + route.format(p=_q("../../secret.md")), json={"name": "x"})
    assert r.status_code == 403
    assert secret.exists() and "top secret" in secret.read_text(encoding="utf-8")


@pytest.mark.parametrize("which", range(4))
def test_rename_refuses_outside_path(client, layout, which):
    _, secret = layout
    p = _q(_outside_paths(secret)[which])
    r = client.post(f"/api/projects/p/rename/{p}", json={"new_path": "renamed.md"})
    assert r.status_code == 403
    assert secret.exists()
    assert not (secret.parent / "renamed.md").exists()


def test_archiving_an_outside_absolute_path_only_drops_the_reference(client, layout):
    _, secret = layout
    r = client.post(f"/api/projects/p/archive-markdown/{_q(str(secret))}")
    assert r.status_code == 200
    assert r.json()["archived_as"] is None
    assert secret.exists()


def test_link_rewrite_refuses_outside_paths(client, layout):
    r = client.post("/api/projects/p/links/rewrite", json={"old_path": "../b.md", "new_path": "../../secret.md"})
    assert r.status_code == 403


def test_inside_paths_still_work(client, layout):
    md, _ = layout
    for p in ["../a.md", "../sub/../a.md", str(md / "a.md")]:
        r = client.get(f"/api/projects/p/markdown/{_q(p)}")
        assert r.status_code == 200, p
        assert "Alpha" in r.json()["content"]
    assert client.put(f"/api/projects/p/markdown/{_q('../a.md')}", json={"content": "# A2\n"}).status_code == 200
    assert (md / "a.md").read_text(encoding="utf-8") == "# A2\n"


def test_outside_entry_in_hierarchy_is_missing_and_never_read(client, layout):
    tree = {"root": [
        {"path": "../a.md", "title": "A", "order": 0, "children": []},
        {"path": "../../secret.md", "title": "S", "order": 1, "children": [
            {"path": "../b.md", "title": "B", "order": 0, "children": []},
        ]},
    ]}
    assert client.put("/api/projects/p/collection", json={"collection": tree}).status_code == 200

    root = client.get("/api/projects/p/collection").json()["root"]
    assert [n["missing"] for n in root] == [False, True]
    assert root[1]["title"] == "S"
    assert root[1]["children"][0]["title"] == "Beta" and not root[1]["children"][0]["missing"]

    export = client.get("/api/projects/p/export/html")
    assert export.status_code == 200
    assert "Alpha" in export.text and "Beta" in export.text
    assert "top secret" not in export.text

    report = client.get("/api/projects/p/report/html")
    assert report.status_code == 200
    assert "top secret" not in report.text


def test_outside_entry_in_unlinked_is_dropped(client, layout):
    client.put("/api/projects/p/collection", json={"collection": {"root": []}})
    unlinked = [{"path": "../../secret.md", "title": "S", "children": [], "order": 0}]
    assert client.put("/api/projects/p/unlinked", json={"nodes": unlinked}).status_code == 200
    paths = [o["path"] for o in client.get("/api/projects/p/orphans").json()]
    assert "../../secret.md" not in paths
    assert sorted(paths) == ["../a.md", "../b.md"]
