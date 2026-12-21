"""Authenticated WCB1 envelope. The private plaintext is parsed only after verification."""

import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

from .storage import BackupError

MAGIC = b"WCB1"
BLOCK = 1024 * 1024


def encrypt(source, destination, key):
    nonce = os.urandom(12)
    cipher = Cipher(algorithms.AES(key), modes.GCM(nonce)).encryptor()
    cipher.authenticate_additional_data(MAGIC)
    with source.open("rb") as plain, destination.open("xb") as out:
        out.write(MAGIC + nonce)
        while chunk := plain.read(BLOCK):
            out.write(cipher.update(chunk))
        out.write(cipher.finalize())
        out.write(cipher.tag)
        out.flush()
        os.fsync(out.fileno())


def decrypt(source, destination, key):
    with source.open("rb") as encrypted:
        length = encrypted.seek(0, 2) - 32
        if length <= 0:
            raise BackupError("Incomplete archive.")
        encrypted.seek(-16, 2)
        tag = encrypted.read(16)
        encrypted.seek(0)
        if encrypted.read(4) != MAGIC:
            raise BackupError("Unknown backup format.")
        nonce = encrypted.read(12)
        cipher = Cipher(algorithms.AES(key), modes.GCM(nonce, tag)).decryptor()
        cipher.authenticate_additional_data(MAGIC)
        try:
            with destination.open("xb") as out:
                while length:
                    chunk = encrypted.read(min(length, BLOCK))
                    if not chunk:
                        raise BackupError("Truncated backup.")
                    length -= len(chunk)
                    out.write(cipher.update(chunk))
                out.write(cipher.finalize())
        except InvalidTag as exc:
            raise BackupError("Incorrect recovery code or damaged archive.") from exc
