import pytest
from django.test import Client


@pytest.fixture
def webapp(tmp_path, settings):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text(
        '<div id="root"></div><script src="/assets/index-a1.js"></script>'
    )
    (tmp_path / "assets/index-a1.js").write_text("console.log(1)")
    (tmp_path / "secret.txt").write_text("private")
    settings.WEBAPP_DIR = tmp_path
    return Client()


@pytest.mark.parametrize("path", ["/", "/backups", "/employee-leaves", "/a/b"])
def test_interface_routes_serve_index(webapp, path):
    response = webapp.get(path)
    assert response.status_code == 200
    assert b'id="root"' in response.content
    policy = response["Content-Security-Policy"]
    assert "script-src 'self'" in policy and "frame-ancestors 'none'" in policy
    assert (
        "no-store" in response["Cache-Control"]
        or "max-age=0" in response["Cache-Control"]
    )


def test_assets_are_fingerprinted_and_confined(webapp):
    response = webapp.get("/assets/index-a1.js")
    assert response.status_code == 200
    assert b"".join(response.streaming_content) == b"console.log(1)"
    assert "immutable" in response["Cache-Control"]
    assert response["Content-Type"].startswith(
        ("text/javascript", "application/javascript")
    )
    for path in (
        "/assets/missing.js",
        "/assets/..%2Fsecret.txt",
        "/assets/.hidden.js",
        "/assets/index-a1.txt",
        "/secret.txt",
        "/index.html",
    ):
        assert webapp.get(path).status_code == 404, path


def test_api_paths_never_fall_back_to_interface(webapp):
    assert webapp.get("/api/v1/unknown/").status_code == 404
    assert webapp.post("/backups").status_code == 405


def test_console_remains_and_unbuilt_root_falls_back(tmp_path, settings):
    settings.WEBAPP_DIR = tmp_path / "missing"
    client = Client()
    assert b"Backup and recovery" in client.get("/").content
    assert b"Backup and recovery" in client.get("/console/").content
