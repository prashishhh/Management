"""Run an isolated local register QA workspace. Stop with Enter."""

import http.client
import os
import secrets
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path


def wait_for_health(port, *servers):
    for attempt in range(100):
        if any(server.poll() is not None for server in servers):
            raise RuntimeError(f"Test server exited while checking port {port}.")
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=2)
        try:
            conn.request("GET", "/api/v1/system/health/")
            if conn.getresponse().status == 200:
                break
        except OSError:
            pass
        finally:
            conn.close()
        time.sleep(0.1)
    else:
        raise RuntimeError(f"Service unavailable on port {port}")


root = Path(__file__).resolve().parents[2]


def run_suite(tmp, suite, api=8011, web=5181):
    env = {
        k: v for k, v in os.environ.items() if not k.startswith(("OFFICE_", "DJANGO_"))
    }
    env["OFFICE_DATA"] = str(Path(tmp) / "office")
    # The report fixture creates all records through the API, providing a complete history.
    env["QA_DIRECTORY_SIZE"] = "0" if suite == "reports-roundtrip" else "28"
    env["QA_EXPORTS"] = tmp
    env["QA_API"] = f"http://127.0.0.1:{api}"
    env["QA_ORIGIN"] = f"http://127.0.0.1:{web}"
    env["QA_WEB_PORT"] = str(web)
    env["QA_PASSWORD"] = secrets.token_urlsafe(20)
    env["QA_PYTHON"] = sys.executable
    env["QA_JPG"] = str(Path(tmp) / "scan.jpeg")
    env["QA_PDF"] = str(Path(tmp) / "contract.pdf")
    env.setdefault("QA_LETTERHEAD", str(Path(tmp) / "a4.pdf"))
    env["QA_IMAGE"] = str(Path(tmp) / "portrait.png")

    def run(*args):
        subprocess.run(
            [sys.executable, *args],
            env=env,
            cwd=root / "backend",
            check=True,
            stdout=subprocess.DEVNULL,
        )

    run("initialize.py")
    # The first-run suite needs an office with no accounts at all.
    if suite != "setup-browser":
        run(
            "manage.py",
            "shell",
            "-c",
            """
import os
from accounts.models import User
from employees.models import Employee,Department,Position
from core.testing_files import image_bytes, pdf_bytes
from django.conf import settings
User.objects.create_superuser('qaowner',password=os.environ['QA_PASSWORD'])
User.objects.create_user('qastaff',password=os.environ['QA_PASSWORD'])
(settings.DATA.parent/'portrait.png').write_bytes(image_bytes())
(settings.DATA.parent/'contract.pdf').write_bytes(pdf_bytes(2))
(settings.DATA.parent/'a4.pdf').write_bytes(pdf_bytes(1, (595.28, 841.89)))
(settings.DATA.parent/'scan.jpeg').write_bytes(image_bytes('JPEG'))
for i in range(int(os.environ['QA_DIRECTORY_SIZE'])):
    dept,role=[('Operations','Manager'),('Finance','Accountant'),('Design','Designer')][i%3]
    name=['Asha Karki','Mira Thapa','Bikash Gurung','Samir Shrestha','Nisha Rai','Puja Shah'][i-22] if i>=22 else f'Employee {i+1}'
    Employee.objects.create(full_name=name,joined_on='2024-01-01',active=i%5!=0,department=Department.objects.get_or_create(name=dept)[0],designation=Position.objects.get_or_create(name=role)[0])
""",
        )
    django = subprocess.Popen(
        # The same server and settings as the installed app. Django's own test
        # server resets connections when a page opens many at once.
        [
            sys.executable,
            "-m",
            "gunicorn",
            "config.wsgi",
            f"--bind=127.0.0.1:{api}",
            "--workers=1",
            "--timeout=300",
            "--log-level=error",
        ],
        env=env,
        cwd=root / "backend",
        stderr=subprocess.DEVNULL,
    )
    try:
        wait_for_health(api, django)
        vite = subprocess.Popen(
            [
                "node",
                "--input-type=module",
                "-e",
                """
import { createServer } from 'vite';
const server=await createServer({server:{host:'127.0.0.1',port:Number(process.env.QA_WEB_PORT),strictPort:true,proxy:{'/api':{target:process.env.QA_API,changeOrigin:false}}}});
await server.listen();
server.printUrls();
""",
            ],
            cwd=root / "frontend",
            env=env,
        )
        try:
            wait_for_health(web, django, vite)
            if suite:
                subprocess.run(
                    ["node", f"tests/{suite}.mjs"],
                    cwd=root / "frontend",
                    env=env,
                    check=True,
                    timeout=90,
                )
                if suite == "analytics-browser":
                    subprocess.run(
                        [sys.executable, "tests/verify-analytics.py", tmp],
                        cwd=root / "frontend",
                        check=True,
                    )
            else:
                input(
                    f"Temporary owner qaowner and staff qastaff use {env['QA_PASSWORD']}. Enter to stop.\n"
                )
        finally:
            vite.terminate()
            vite.wait()
    finally:
        django.terminate()
        django.wait()


def main():
    if "--test" in sys.argv:
        suites = [
            "employee-roundtrip",
            "expense-roundtrip",
            "letter-roundtrip",
            "document-roundtrip",
            "payroll-roundtrip",
            "leave-roundtrip",
            "reports-roundtrip",
            "audit-roundtrip",
            "backups-roundtrip",
        ]
    elif "--browser" in sys.argv:
        suites = [
            "expense-browser",
            "income-browser",
            "letter-browser",
            "document-browser",
            "staffing-browser",
            "analytics-browser",
            "backups-browser",
            "setup-browser",
            "password-browser",
        ]
    else:
        suites = [None]
    if "--documents" in sys.argv:
        suites = [name for name in suites if name.startswith("document-")]
    elif "--staffing" in sys.argv:
        suites = [
            name
            for name in suites
            if name.startswith(("payroll-", "leave-", "staffing-"))
        ]
    elif "--income" in sys.argv:
        suites = [name for name in suites if name.startswith("income-")]
    elif "--password" in sys.argv:
        suites = [name for name in suites if name.startswith("password-")]
    elif "--backups" in sys.argv:
        suites = [name for name in suites if name.startswith(("backups-", "setup-"))]
    elif "--analytics" in sys.argv:
        suites = [
            name
            for name in suites
            if name.startswith(("reports-", "audit-", "analytics-"))
        ]

    # Each suite has its own database, media folder and login throttle state.
    def run(index, suite):
        with tempfile.TemporaryDirectory() as tmp:
            run_suite(tmp, suite, 8011 + index, 5181 + index)

    # Separate ports let a few suites share the time.
    with ThreadPoolExecutor(max_workers=4) as pool:
        for job in [pool.submit(run, *item) for item in enumerate(suites)]:
            job.result()


if __name__ == "__main__":
    main()
