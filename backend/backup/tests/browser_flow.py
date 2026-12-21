"""Run in a separate process with a disposable file-based office."""

from io import BytesIO

import django
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client
from PIL import Image


def exercise():
    django.setup()

    from accounts.models import User
    from backup.storage import Store

    store = Store.current()
    client = Client(enforce_csrf_checks=True, HTTP_HOST="wecanmanagement")
    url = "/api/v1/recovery/"
    login = "/api/v1/auth/session/"
    health = "/api/v1/system/health/"
    assert client.get("/", HTTP_HOST="foreign.invalid").status_code == 400
    assert client.get("/").status_code == 200
    assert client.get(health).status_code == 200
    assert client.post(url, {"action": "bootstrap"}).status_code == 403

    def post(action, expected=200, **fields):
        csrf = client.get(url).json()["csrf"]
        reply = client.post(url, {"action": action, **fields}, HTTP_X_CSRFTOKEN=csrf)
        assert reply.status_code == expected, (
            action,
            reply.status_code,
            reply.content[:160],
        )
        return reply.json()

    credentials = {"username": "officeowner", "password": "Geology-Sample-90342"}
    token = store.issue_token()
    post("bootstrap", 403, **credentials)
    post("bootstrap", 400, setup=token, username="office", password="123")
    post("bootstrap", setup=token, **credentials)
    assert not store.valid_token(token)
    post("list", 403)
    staff = User.objects.create_user("staff", password="test")
    client.force_login(staff)
    post("enable", 403)
    client.logout()
    assert (
        client.post(
            login, credentials, HTTP_X_CSRFTOKEN=client.get(url).json()["csrf"]
        ).status_code
        == 200
    )
    csrf = client.get(login).json()["csrf"]

    def create(path, **fields):
        reply = client.post("/api/v1/" + path + "/", fields, HTTP_X_CSRFTOKEN=csrf)
        assert reply.status_code == 201, (path, reply.status_code, reply.content[:200])
        return reply.json()

    employee = create(
        "employees",
        full_name="First Employee",
        department="Operations",
        designation="Associate",
        joined_on="2024-05-01",
    )
    person = employee["id"]
    day = "2024-05-03"
    create(
        "employee-leaves", employee=person, category="Annual", start_on=day, end_on=day
    )
    expense = create(
        "expenses",
        title="Travel",
        category="Operations",
        payment_method="Cash",
        date=day,
        amount="300.45",
    )
    letter_fields = dict(
        subject="Delivery", party="Supplier", direction="OUT", date=day
    )
    letter = create("letters", **letter_fields)
    image = BytesIO()
    Image.new("RGB", (8, 8), "blue").save(image, "PNG")
    receipt = create(
        f"expenses/{expense['id']}/receipts",
        files=SimpleUploadedFile("receipt.png", image.getvalue()),
    )[0]
    attachment = create(
        "documents",
        letter=letter["id"],
        title="Scan",
        category="Letter",
        file=SimpleUploadedFile("letter.png", image.getvalue()),
    )
    create("payroll", employee=person, kind="rate", date="2024-05-01", amount="20000")
    create("payroll", employee=person, kind="payment", date=day, amount="12500.25")
    report_url = "/api/v1/reports/summary/?from=2024-05-01&to=2024-05-31"
    report = client.get(report_url).json()
    assert report["expenses"]["total_npr"] == "300.45"
    assert report["payroll_npr"]["payment"] == "12500.25"
    assert report["leave_requests"] == {"pending": 1}
    assert client.get("/api/v1/audit/integrity/").json()["status"] == "ok"

    post(["list", "enable"], 400)
    code = post("enable")["code"]
    post("enable", 400)
    assert post("create")["status"] == "verified"
    assert client.get("/api/v1/dashboard/").json()["backup"]["status"] == "verified"
    point = post("list")["archives"][0]
    source = store.local / point["name"]
    fetch = "/api/v1/recovery/download/"
    wanted = {"source": point["source"], "name": point["name"]}
    archive = client.get(fetch, wanted)
    assert archive.status_code == 200, archive.content[:300]
    assert "attachment" in archive["Content-Disposition"]
    assert b"".join(archive.streaming_content) == source.read_bytes()
    assert client.get(fetch, {**wanted, "name": "../office.sqlite3"}).status_code == 404
    assert client.get(fetch, {"name": point["name"]}).status_code == 400
    assert (
        client.get(
            fetch + f"?source=local&source=local&name={point['name']}"
        ).status_code
        == 400
    )
    from audit.models import Event

    logged = Event.objects.filter(resource__startswith="backup.").order_by("pk")
    assert [(e.resource, e.action) for e in logged] == [
        ("backup.settings", "enable"),
        ("backup.archive", "create"),
        ("backup.archive", "download"),
    ]
    assert logged.last().changes == wanted
    other = Client(HTTP_HOST="wecanmanagement")
    assert other.get(fetch, wanted).status_code == 403
    other.force_login(staff)
    assert other.get(fetch, wanted).status_code == 403
    assert client.get(fetch, {**wanted, "bytes": 1}).status_code == 400
    preview = post("verify", code=code, **point)
    assert preview["counts"]["accounts_user"] == 2
    post("restore", 400, code=code, confirm="RESTORE", **point)
    session = client.cookies["sessionid"].value
    store.data.rename(store.data.with_name("lost"))
    assert client.get(health).status_code == 503
    assert client.get(login).status_code == 503
    assert client.get(url).json()["mode"] == "database_missing"
    # The interface and console stay reachable to guide recovery; data routes do not.
    for page in ("/", "/backups", "/console/"):
        assert client.get(page).status_code == 200, page
    assert client.get("/api/v1/dashboard/").status_code == 503
    assert not store.data.exists()
    post("list", 403)
    token = store.issue_token()

    def upload():
        return SimpleUploadedFile("backup.wcb", source.read_bytes())

    preview = post("verify", setup=token, archive=upload(), code=code)
    post(
        "restore",
        setup=token,
        archive=upload(),
        confirm="RESTORE",
        code=code,
        fingerprint=preview["fingerprint"],
    )
    assert not store.valid_token(token)
    assert client.get(health).status_code == 200
    client.cookies["sessionid"] = session
    assert client.get(login).json()["user"] is None
    assert (
        client.post(
            login, credentials, HTTP_X_CSRFTOKEN=client.get(url).json()["csrf"]
        ).status_code
        == 200
    )
    assert client.get(report_url).json() == report
    assert (
        client.get(
            f"/api/v1/payroll/statement/?employee={person}&month=2024-05"
        ).json()["balance_npr"]
        == "7499.75"
    )
    assert (
        client.get(f"/api/v1/letters/{letter['id']}/").json()["attachment_count"] == 1
    )
    assert client.get(f"/api/v1/expenses/{expense['id']}/").json()["receipt_count"] == 1
    download = client.get(f"/api/v1/documents/{receipt['id']}/download/")
    assert b"".join(download.streaming_content) == image.getvalue()
    assert client.get(
        f"/api/v1/documents/{attachment['id']}/preview/"
    ).content.startswith(b"\x89PNG")
    assert client.get("/api/v1/audit/integrity/").json()["issues"] == []
    csrf = client.get(login).json()["csrf"]
    assert create("letters", **letter_fields)["reference"].endswith("/0002")
    assert client.get("/api/v1/reports/export/?type=xlsx").content.startswith(b"PK")
    assert post(
        "restore",
        code=code,
        confirm="RESTORE",
        fingerprint=preview["fingerprint"],
        **point,
    )["previous"]
    assert client.get(login).json()["user"] is None
    store.db.write_bytes(b"corrupt")
    assert client.get(health).status_code == 503
    assert client.get(url).json()["mode"] == "database_unavailable"
