"""Build on a Mac matching the target architecture. No install-time network required."""

import argparse
import hashlib
import platform
import plistlib
import shutil
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
NAME = "WeCan Management"
PYTHON = "3.13.14"
IDENTIFIER = "local.wecan.management"


def run(*args, **kwargs):
    subprocess.run(args, check=True, **kwargs)


def copy_backend(destination):
    for src in (ROOT / "backend").rglob("*"):
        rel = src.relative_to(ROOT / "backend")
        if src.is_symlink() or any(
            p.startswith(".") or p in {"__pycache__", "tests"} for p in rel.parts
        ):
            continue
        if (
            src.suffix not in {".py", ".html", ".css", ".js"}
            or src.name in {"conftest.py", "testing.py", "testing_files.py"}
            or src.name.startswith("test_")
        ):
            continue
        target = destination / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, target)


WEB_FILES = {".html", ".js", ".css", ".svg", ".png", ".ico", ".woff2"}


def copy_webapp(destination):
    """Build the React interface and stage only the files a browser needs."""
    frontend = ROOT / "frontend"
    if not (frontend / "node_modules/.bin/vite").is_file():
        run("npm", "ci", "--no-audit", "--no-fund", cwd=frontend)
    with tempfile.TemporaryDirectory() as out:
        output = Path(out) / "dist"
        run(
            "npm",
            "run",
            "build",
            "--",
            "--outDir",
            output,
            "--emptyOutDir",
            cwd=frontend,
        )
        if not (output / "index.html").is_file():
            raise RuntimeError("Interface build produced no index.html")
        for src in output.rglob("*"):
            if src.is_symlink() or not src.is_file() or src.suffix not in WEB_FILES:
                continue
            target = destination / src.relative_to(output)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, target)


def build(folder, version, cache):
    contents = folder / (NAME + ".app") / "Contents"
    payload = contents / "Resources"
    payload.mkdir(parents=True)
    runtime = payload / "runtime"
    uv = ["uv", "--cache-dir", cache / "uv"]
    run(*uv, "python", "install", PYTHON, "--install-dir", cache / "python", "--no-bin")
    archive = next((cache / "python").glob(f"cpython-{PYTHON}-macos-*"))
    shutil.copytree(
        archive, runtime, symlinks=True, ignore=shutil.ignore_patterns("__pycache__")
    )
    python = runtime / "bin/python3.13"
    req = payload / "requirements.txt"
    req.write_text(
        "\n".join(
            line
            for line in (ROOT / "requirements.txt").read_text().splitlines()
            if not line.startswith(("pytest", "pluggy==", "iniconfig==", "pygments=="))
        )
        + "\n"
    )
    run(
        *uv,
        "pip",
        "install",
        "--python",
        python,
        "--target",
        runtime / "lib/python3.13/site-packages",
        "--link-mode",
        "copy",
        "--no-deps",
        "--only-binary",
        ":all:",
        "-r",
        req,
    )
    copy_backend(payload / "backend")
    copy_webapp(payload / "backend/webapp")
    for filename in ("control.py", "server.py", "proxy.py"):
        shutil.copy2(HERE / filename, payload / filename)
    (payload / "version").write_text(version)
    (contents / "Info.plist").write_bytes(
        plistlib.dumps(
            {
                "CFBundleName": NAME,
                "CFBundleIdentifier": IDENTIFIER,
                "CFBundleExecutable": "start",
                "CFBundlePackageType": "APPL",
                "CFBundleVersion": version,
                "CFBundleShortVersionString": version,
                "LSMinimumSystemVersion": "13.0",
                "LSUIElement": True,
            }
        )
    )
    start = contents / "MacOS/start"
    start.parent.mkdir()
    start.write_text("""#!/bin/sh
set -eu
cd "$(dirname "$0")/../Resources"
exec ./runtime/bin/python3.13 -I -B control.py
""")
    start.chmod(0o755)
    # Run using the bundled interpreter, no checkout or user packages.
    with tempfile.TemporaryDirectory() as data:
        import os

        env = dict(
            os.environ,
            OFFICE_DATA=data,
            OFFICE_BACKUPS=data + "-unused",
            PYTHONDONTWRITEBYTECODE="1",
        )
        run(python, "-E", "-s", "-B", "initialize.py", cwd=payload / "backend", env=env)
        run(
            python,
            "-E",
            "-s",
            "-B",
            "manage.py",
            "check",
            cwd=payload / "backend",
            env=env,
        )
        run(
            python,
            "-I",
            "-B",
            "-c",
            "import gunicorn, pypdfium2, PIL, xlsxwriter, fpdf, uharfbuzz, cryptography",
            env=env,
        )
        run(
            python,
            "-E",
            "-s",
            "-B",
            "-c",
            "import django; django.setup(); from django.conf import settings; "
            "assert (settings.WEBAPP_DIR / 'index.html').is_file(), settings.WEBAPP_DIR",
            cwd=payload / "backend",
            env=dict(env, DJANGO_SETTINGS_MODULE="config.settings"),
        )
    return payload


def verify_payload(root, package, expanded):
    """Check that the installer contains every staged file, link and executable."""
    run("pkgutil", "--expand-full", package, expanded)
    payload = expanded / "Payload"
    count = 0
    for source in root.rglob("*"):
        relative = source.relative_to(root)
        target = payload / relative
        if source.is_symlink():
            valid = target.is_symlink() and source.readlink() == target.readlink()
        elif source.is_dir():
            continue
        elif not target.is_file() or target.is_symlink():
            valid = False
        else:
            with source.open("rb") as original, target.open("rb") as packed:
                valid = (
                    hashlib.file_digest(original, "sha256").digest()
                    == hashlib.file_digest(packed, "sha256").digest()
                )
            valid = valid and (source.stat().st_mode & 0o111) == (
                target.stat().st_mode & 0o111
            )
        if not valid:
            raise RuntimeError(f"Package differs from staged file {relative}")
        count += 1
    print(f"Verified {count} packaged files and links against staging.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=HERE / "dist/cache")
    args = parser.parse_args()
    version = datetime.now(timezone.utc).strftime("%Y%m%d.%H%M.%S")
    dist = HERE / "dist"
    dist.mkdir(exist_ok=True)
    package = dist / f"WeCanManagement-{platform.machine()}-{version}.pkg"
    with tempfile.TemporaryDirectory() as stage:
        root = Path(stage) / "root"
        build(root, version, args.cache.resolve())
        spec = Path(stage) / "components.plist"
        run("pkgbuild", "--analyze", "--root", root, spec)
        components = plistlib.loads(spec.read_bytes())
        for item in components:
            item["BundleIsRelocatable"] = False
            item["BundleOverwriteAction"] = "upgrade"
        spec.write_bytes(plistlib.dumps(components))
        run(
            "pkgbuild",
            "--root",
            root,
            "--component-plist",
            spec,
            "--identifier",
            IDENTIFIER,
            "--version",
            version,
            "--install-location",
            "/Applications",
            package,
        )
        verify_payload(root, package, Path(stage) / "expanded")
    with package.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    package.with_suffix(".sha256").write_text(f"{digest}  {package.name}\n")
    print(package)


if __name__ == "__main__":
    main()
