import pytest


def test_schema_is_private(browser, db):
    assert browser.get("/api/v1/schema/").status_code == 403


@pytest.mark.parametrize("module", ["expenses", "letters", "documents", "employees"])
def test_archives_are_owner_only(staff, module):
    assert staff.get(f"/api/v1/{module}/?archived=true").status_code == 403


def test_session_response_cannot_be_cached(browser, db):
    response = browser.get("/api/v1/auth/session/")
    assert "no-store" in response.get("Cache-Control", "")


def test_business_api_requires_login(browser, db):
    from django.urls import reverse

    from config.urls import router

    for route in router.urls:
        args = [1] if "pk" in route.pattern.regex.groupindex else []
        url = reverse(route.name, args=args)
        for method in tuple(route.callback.actions):
            response = browser.generic(method.upper(), url)
            assert response.status_code == 403, (method, url, response.status_code)
    assert browser.get("/api/v1/dashboard/").status_code == 403
    assert browser.post("/api/v1/auth/password/").status_code == 403


@pytest.mark.parametrize("path", ["audit/", "staff/", "payroll/", "schema/"])
def test_owner_access_only(signed_in, owner, path):
    url = "/api/v1/" + path
    assert signed_in.get(url).status_code == 403
    assert owner.get(url).status_code == 200


@pytest.mark.parametrize(
    "path", ["employees", "letters", "expenses", "documents", "payroll"]
)
def test_staff_cannot_delete_or_restore(signed_in, path):
    url = f"/api/v1/{path}/1/"
    assert signed_in.delete(url).status_code == 403
    assert signed_in.post(url + "restore/").status_code == 403
