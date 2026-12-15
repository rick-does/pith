import time
from pathlib import Path
from urllib.parse import quote

import yaml

from backend import config, utils


def _write(path: Path, text: str) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return path


def _q(path: str) -> str:
    return quote(path, safe="")


def _registry() -> dict:
    return yaml.safe_load(config.PROJECTS_FILE.read_text(encoding="utf-8")) or {}


def _orphan_paths(client, project):
    return sorted(o["path"] for o in client.get(f"/api/projects/{project}/orphans").json())


def test_default_project(client, home):
    assert client.post("/api/projects/p1", json={}).status_code == 200
    md_dir = home / "pith-projects" / "p1"
    assert md_dir.is_dir()
    assert (md_dir / "new-project-guide.md").exists()
    tree = yaml.safe_load((md_dir / ".pith" / "tree.yaml").read_text(encoding="utf-8"))
    assert tree["root"][0]["path"] == "../new-project-guide.md"
    assert client.post("/api/projects/p1/markdown/a.md").json()["path"] == "../a.md"
    assert "../a.md" in _orphan_paths(client, "p1")
    assert (md_dir / ".pith" / "unlinked.yaml").exists()
    assert Path(_registry()["p1"]["markdowns_dir"]) == md_dir


def test_many_projects_list_quickly(client, home):
    registry = {}
    for i in range(200):
        md_dir = home / "many" / f"p{i}"
        md_dir.mkdir(parents=True)
        registry[f"p{i}"] = {"title": f"Project {i}", "markdowns_dir": str(md_dir)}
    config.PROJECTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    config.PROJECTS_FILE.write_text(yaml.dump(registry), encoding="utf-8")
    start = time.perf_counter()
    listed = client.get("/api/projects").json()
    elapsed = time.perf_counter() - start
    assert len(listed) == 200
    assert elapsed < 2, f"/api/projects took {elapsed:.2f}s for 200 projects"


def test_registry_edited_outside_pith_is_picked_up(client, home):
    client.post("/api/projects/e1", json={"title": "Before"})
    assert client.get("/api/projects").json()[0]["title"] == "Before"
    reg = _registry()
    reg["e1"]["title"] = "Edited by hand, longer"
    config.PROJECTS_FILE.write_text(yaml.dump(reg), encoding="utf-8")
    assert client.get("/api/projects").json()[0]["title"] == "Edited by hand, longer"


def test_changing_a_loaded_registry_does_not_change_the_cache(client, home):
    client.post("/api/projects/c1", json={"title": "Kept"})
    reg = utils.load_registry()
    reg["c1"]["title"] = "Changed in memory"
    reg["ghost"] = {}
    assert utils.get_project_title("c1") == "Kept"
    assert not utils.project_exists("ghost")


def test_title_and_notes_are_separate(client, home):
    docs = home / "docs"
    _write(docs / "a.md", "# A\n")
    name = client.post("/api/projects/my-docs", json={"markdowns_dir": str(docs), "title": "My Docs"}).json()["name"]
    assert _registry()[name]["title"] == "My Docs"
    assert "body" not in _registry()[name] and "notes" not in _registry()[name]
    notes = docs / ".pith" / "project-notes.md"
    assert client.get(f"/api/projects/{name}/project-md").json()["content"] == "# My Docs Notes\n"
    client.put(f"/api/projects/{name}/project-md", json={"content": "# Something else\n\nNotes."})
    assert notes.read_text(encoding="utf-8") == "# Something else\n\nNotes."
    assert {p["name"]: p for p in client.get("/api/projects").json()}[name]["title"] == "My Docs"
    paths = client.get(f"/api/projects/{name}/paths").json()
    assert paths["title"] == "My Docs"
    client.put(f"/api/projects/{name}/paths", json={**paths, "title": "Renamed"})
    assert _registry()[name]["title"] == "Renamed"
    assert notes.read_text(encoding="utf-8") == "# Something else\n\nNotes."


def test_project_id_made_unique(client, home):
    assert client.post("/api/projects/dup", json={}).json()["name"] == "dup"
    assert client.post("/api/projects/dup", json={}).json()["name"] == "dup-2"


def test_folder_can_only_be_one_project(client, home):
    docs = home / "docs"
    _write(docs / "a.md", "# A\n")
    assert client.post("/api/projects/f1", json={"markdowns_dir": str(docs)}).status_code == 200
    assert client.post("/api/projects/f2", json={"markdowns_dir": str(docs)}).status_code == 409


def test_existing_pith_folder_is_reused(client, home):
    docs = home / "copied"
    _write(docs / "a.md", "# A\n")
    _write(docs / "b.md", "# B\n")
    _write(docs / ".pith" / "tree.yaml", "root:\n- path: ../a.md\n  title: A\n  order: 0\n  children: []\n")
    _write(docs / ".pith" / "unlinked.yaml", "- path: ../b.md\n  title: B\n  order: 0\n  children: []\n")
    assert client.post("/api/projects/c1", json={"markdowns_dir": str(docs)}).status_code == 200
    assert [n["path"] for n in client.get("/api/projects/c1/collection").json()["root"]] == ["../a.md"]
    assert _orphan_paths(client, "c1") == ["../b.md"]


def test_markdowns_dir_at_different_depth(client, home):
    docs = home / "a" / "b" / "c" / "d" / "docs"
    _write(docs / "x.md", "# X\n\nText.\n")
    _write(docs / "y.md", "# Y\n\nSee [x](x.md).\n")
    assert client.post("/api/projects/deep", json={"markdowns_dir": str(docs)}).status_code == 200
    orphans = _orphan_paths(client, "deep")
    assert "../x.md" in orphans and "../y.md" in orphans

    tree = {"root": [{"path": "../y.md", "title": "Y", "order": 0, "children": []},
                     {"path": "../x.md", "title": "X", "order": 1, "children": []}]}
    assert client.put("/api/projects/deep/collection", json={"collection": tree}).status_code == 200

    export = client.get("/api/projects/deep/export/html").text
    assert 'href="#section-1"' in export
    report = client.get("/api/projects/deep/report/html").text
    assert 'id="x-md"' in report

    assert client.post(f"/api/projects/deep/archive-markdown/{_q('../x.md')}").status_code == 200
    assert (docs / "_archive" / "x.md").exists()
    archived = client.get("/api/projects/deep/archived").json()
    assert archived == [{"path": "_archive/x.md", "restore_to": "x.md", "exists": False}]
    assert client.post("/api/projects/deep/restore-archived/_archive/x.md").status_code == 200
    assert (docs / "x.md").exists()
    assert not (docs / "_archive").exists()


def test_yaml_features_blocked_when_off(client, home):
    yaml_file = _write(home / "elsewhere" / "nav.yaml", "pages:\n  - a.md\n")
    assert client.post("/api/projects/y1", json={"tree_yaml": str(yaml_file)}).status_code == 400
    assert client.post("/api/quick-open/yaml", json={"yaml_path": str(yaml_file)}).status_code == 404
    assert client.post("/api/projects/y2", json={}).status_code == 200
    ext = _write(home / "elsewhere" / "ext.md", "# Ext\n")
    assert client.post("/api/projects/y2/external-files", json={"paths": [str(ext)]}).status_code == 404
    paths = client.get("/api/projects/y2/paths").json()
    assert client.put("/api/projects/y2/paths", json={"markdowns_dir": paths["markdowns_dir"], "tree_yaml": str(yaml_file)}).status_code == 400
    assert client.put("/api/projects/y2/paths", json=paths).status_code == 200


def test_moving_markdowns_dir_keeps_paths(client, home):
    docs = home / "docs"
    _write(docs / "a.md", "# A\n")
    _write(docs / "b.md", "# B\n")
    client.post("/api/projects/v1", json={"markdowns_dir": str(docs)})
    tree = {"root": [{"path": "../a.md", "title": "A", "order": 0, "children": []}]}
    client.put("/api/projects/v1/collection", json={"collection": tree})
    _orphan_paths(client, "v1")
    paths = client.get("/api/projects/v1/paths").json()
    moved = home / "moved" / "docs"
    assert client.put("/api/projects/v1/paths", json={**paths, "markdowns_dir": str(moved)}).status_code == 200
    assert (moved / ".pith" / "tree.yaml").exists()
    assert client.get("/api/projects/v1/collection").json()["root"][0]["path"] == "../a.md"
    assert _orphan_paths(client, "v1") == ["../b.md"]
    assert "tree_yaml" not in _registry()["v1"]


def test_yaml_features_allowed_when_on(client, home):
    config.FILES_OUTSIDE_MARKDOWNS_DIR = True
    yaml_file = _write(home / "elsewhere" / "nav.yaml", "pages:\n  - a.md\n")
    _write(home / "elsewhere" / "a.md", "# A\n")
    assert client.post("/api/quick-open/yaml", json={"yaml_path": str(yaml_file)}).status_code == 200


def test_auto_discovery_uses_folder_as_markdowns_dir(client, home):
    drop = home / "pith-projects" / "drop"
    _write(drop / "a.md", "# A\n")
    _write(drop / "sub" / "b.md", "# B\n")
    stray = _write(drop / "tree.yaml", "something: else\n")
    assert client.get("/api/discover-projects").json()["created"] == ["drop"]
    assert not (drop / "new-project-guide.md").exists()
    paths = client.get("/api/projects/drop/paths").json()
    assert Path(paths["markdowns_dir"]) == drop
    assert Path(paths["tree_yaml"]) == drop / ".pith" / "tree.yaml"
    assert stray.read_text(encoding="utf-8") == "something: else\n"
    orphans = _orphan_paths(client, "drop")
    assert "../a.md" in orphans and "../sub/b.md" in orphans


def test_missing_file_is_kept_in_tree(client, home):
    docs = home / "docs"
    _write(docs / "a.md", "# A\n")
    _write(docs / "b.md", "# B\n")
    client.post("/api/projects/m1", json={"markdowns_dir": str(docs)})
    tree = {"root": [{"path": "../a.md", "title": "A", "order": 0,
                      "children": [{"path": "../b.md", "title": "B", "order": 0, "children": []}]}]}
    client.put("/api/projects/m1/collection", json={"collection": tree})
    (docs / "a.md").unlink()

    coll = client.get("/api/projects/m1/collection").json()
    assert coll["root"][0]["missing"] is True
    assert coll["root"][0]["children"][0]["path"] == "../b.md"

    client.put("/api/projects/m1/collection", json={"collection": coll})
    saved = yaml.safe_load((docs / ".pith" / "tree.yaml").read_text(encoding="utf-8"))
    assert saved["root"][0]["path"] == "../a.md"
    assert "missing" not in saved["root"][0]


def test_unreachable_project_is_kept(client, home):
    docs = home / "gone"
    _write(docs / "a.md", "# A\n")
    client.post("/api/projects/u1", json={"markdowns_dir": str(docs)})
    import shutil
    shutil.rmtree(docs)
    projects = {p["name"]: p for p in client.get("/api/projects").json()}
    assert projects["u1"]["available"] is False
    assert "u1" in _registry()


def test_delete_project_keeps_pith_folder(client, home):
    docs = home / "docs"
    _write(docs / "a.md", "# A\n")
    client.post("/api/projects/d1", json={"markdowns_dir": str(docs)})
    assert client.delete("/api/projects/d1").status_code == 200
    assert "d1" not in _registry()
    assert (docs / ".pith" / "tree.yaml").exists()


def test_rename_does_not_overwrite(client, home):
    docs = home / "docs"
    _write(docs / "a.md", "# A\n")
    _write(docs / "b.md", "# B\n")
    client.post("/api/projects/r1", json={"markdowns_dir": str(docs)})
    assert client.post(f"/api/projects/r1/rename/{_q('../a.md')}", json={"new_path": "b.md"}).status_code == 409
    assert (docs / "a.md").read_text(encoding="utf-8") == "# A\n"
    assert (docs / "b.md").read_text(encoding="utf-8") == "# B\n"


def test_link_checker_ignores_non_file_links(client, home):
    docs = home / "docs"
    _write(docs / "real file.md", "# Real\n")
    _write(docs / "a.md", "\n".join([
        "# A",
        "[mail](mailto:someone@example.com)",
        "[titled](real%20file.md \"Title\")",
        "[angle](<real file.md>)",
        "[root](/real%20file.md)",
        "`[code](nope.md)`",
        "```",
        "[fenced](nope.md)",
        "```",
        "[broken](missing.md)",
    ]))
    client.post("/api/projects/l1", json={"markdowns_dir": str(docs)})
    broken = client.get(f"/api/projects/l1/links/validate/{_q('../a.md')}").json()
    assert [b["target"] for b in broken] == ["missing.md"]


def test_links_rewritten_after_rename(client, home):
    docs = home / "docs"
    _write(docs / "sub" / "b.md", "# B\n")
    a = _write(docs / "a.md", "# A\n\nSee [b](sub/b.md#part) and [again](sub/b.md).\n")
    client.post("/api/projects/w1", json={"markdowns_dir": str(docs)})
    new_path = client.post(f"/api/projects/w1/rename/{_q('../sub/b.md')}", json={"new_path": "c.md"}).json()["new_path"]
    assert new_path == "../sub/c.md"
    incoming = client.get(f"/api/projects/w1/links/incoming/{_q('../sub/b.md')}").json()
    assert [i["path"] for i in incoming] == ["../a.md"]
    result = client.post("/api/projects/w1/links/rewrite", json={"old_path": "../sub/b.md", "new_path": new_path}).json()
    assert result["count"] == 1
    assert a.read_text(encoding="utf-8") == "# A\n\nSee [b](sub/c.md#part) and [again](sub/c.md).\n"


def test_use_as_template_without_json_body(client, home):
    docs = home / "docs"
    _write(docs / "a.md", "# A\n\nBody.\n")
    client.post("/api/projects/t1", json={"markdowns_dir": str(docs)})
    r = client.post(f"/api/projects/t1/template/from-file/{_q('../a.md')}", content=b"not json",
                    headers={"Content-Type": "text/plain"})
    assert r.status_code == 200
    assert r.json()["content"] == "# A\n\nBody.\n"


def test_external_file_already_in_tree_by_relative_path_is_refused(client, home):
    config.FILES_OUTSIDE_MARKDOWNS_DIR = True
    docs = home / "docs"
    _write(docs / "a.md", "# A\n")
    ext = _write(home / "elsewhere" / "ext.md", "# Ext\n")
    client.post("/api/projects/x1", json={"markdowns_dir": str(docs)})
    tree = {"root": [{"path": "../../elsewhere/ext.md", "title": "Ext", "order": 0, "children": []}]}
    assert client.put("/api/projects/x1/collection", json={"collection": tree}).status_code == 200
    r = client.post("/api/projects/x1/external-files", json={"paths": [str(ext)]})
    assert r.status_code == 409
