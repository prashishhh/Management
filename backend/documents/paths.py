"""One flat attachment folder shared by uploads, integrity checks and recovery."""

import re
from pathlib import Path

# Includes the original UUID keys and simple pre-migration filenames.
DOCUMENT_NAME = re.compile(r"documents/[a-zA-Z0-9][a-zA-Z0-9._-]{0,89}")


def managed_folder(media):
    media = Path(media)
    folder = media / "documents"
    return not media.is_symlink() and not folder.is_symlink()


def managed_path(media, name):
    if (
        not isinstance(name, str)
        or not DOCUMENT_NAME.fullmatch(name)
        or not managed_folder(media)
    ):
        return False
    path = Path(media) / name
    return not path.is_symlink() and (not path.exists() or path.is_file())
