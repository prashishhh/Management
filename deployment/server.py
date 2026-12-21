"""Run only through launchd, with the release directory as working directory."""

import logging
import os
import sys
from logging.handlers import RotatingFileHandler
from pathlib import Path

from gunicorn.app.base import BaseApplication


class OfficeServer(BaseApplication):
    def load_config(self):
        for key, value in {
            "bind": "127.0.0.1:8000",
            "workers": 1,
            "timeout": 300,
            "graceful_timeout": 30,
            "umask": 0o077,
            "forwarded_allow_ips": "",
            "accesslog": None,
        }.items():
            self.cfg.set(key, value)

    def load(self):
        from config.wsgi import application

        def wrapped(environ, start_response):
            def headers(status, fields, exc_info=None):
                fields.append(("X-WeCan-Release", os.environ["WECAN_VERSION"]))
                return start_response(status, fields, exc_info)

            return application(environ, headers)

        return wrapped


if __name__ == "__main__":
    os.umask(0o077)
    sys.path.insert(0, str(Path(__file__).resolve().parent / "backend"))
    os.chdir(sys.path[0])
    # Never log request paths, tokens or form contents.
    logging.basicConfig(
        handlers=[
            RotatingFileHandler(
                os.environ["WECAN_LOG"], maxBytes=1048576, backupCount=3
            )
        ]
    )
    OfficeServer().run()
