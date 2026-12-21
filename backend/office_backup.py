"""Offline administration. Never pass a recovery code on the command line."""

import argparse
import getpass
import json
import os
import sqlite3
import sys
from pathlib import Path

from backup.catalog import catalog, create, status
from backup.recovery import condition, restore, rollback_interrupted, verify
from backup.storage import BackupError, Store, parse_code


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="action", required=True)
    for name in (
        "setup",
        "setup-token",
        "scheduled",
        "status",
        "list",
        "recover-interrupted",
    ):
        commands.add_parser(name)
    commands.add_parser("create").add_argument(
        "--kind", choices=("manual", "preupdate"), default="manual"
    )
    for name in ("verify", "restore"):
        command = commands.add_parser(name)
        command.add_argument("archive", type=Path)
        command.add_argument("--local-key", action="store_true")
        if name == "restore":
            command.add_argument("--confirm", required=True, choices=["RESTORE"])
    args = parser.parse_args()
    store = Store.current()
    if args.action == "setup":
        with store.lock():
            print(store.setup())
    elif args.action == "setup-token":
        with store.lock():
            if condition(store, full=True) != "ok":
                print(store.issue_token())
    elif args.action in ("create", "scheduled"):
        if args.action == "scheduled" and not store.keyfile.exists():
            return
        print(create(store, "scheduled" if args.action == "scheduled" else args.kind))
    elif args.action == "recover-interrupted":
        with store.lock():
            rollback_interrupted(store)
    elif args.action in ("status", "list"):
        print(json.dumps(status(store) if args.action == "status" else catalog(store)))
    else:
        code = None if args.local_key else getpass.getpass("Recovery code: ")
        key = store.key() if args.local_key else parse_code(code)
        result = (
            verify(store, args.archive, key)
            if args.action == "verify"
            else restore(store, args.archive, key, args.confirm, code)
        )
        print(json.dumps(result))


if __name__ == "__main__":
    try:
        main()
    except (OSError, sqlite3.Error, BackupError) as error:
        sys.exit(f"Backup operation failed: {error}")
