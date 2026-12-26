"""Prepare the Dockur share on Linux. No third-party Python packages needed."""
import hashlib
import os
from pathlib import Path
import secrets
import shutil
import sys
import urllib.request

NODE_URL = "https://nodejs.org/dist/v26.8.2/win-x64/node.exe"
NODE_SHA256 = "23062343ad39fc79f12ae39cfb324e93a20ced5f1d342e7b850c148c022ddbca"
ADDON = Path("out/win/probe.win32-x64-msvc.node")


def prepare_node():
    stage = Path("stage")
    stage.mkdir(exist_ok=True)
    node = stage / "node.exe"
    if not node.exists():
        print("Downloading Windows Node 26.8.2...")
        download = stage / "node.exe.part"
        urllib.request.urlretrieve(NODE_URL, download)
        check_node(download)
        download.replace(node)
    else:
        check_node(node)


def check_node(path):
    with path.open("rb") as binary:
        digest = hashlib.file_digest(binary, "sha256").hexdigest()
    if digest != NODE_SHA256:
        sys.exit(f"Unexpected SHA-256 for {path}. Check the download before running it.")


def prepare_guest():
    for device in ["/dev/kvm", "/dev/net/tun"]:
        if not os.access(device, os.R_OK | os.W_OK):
            sys.exit(f"Cannot access {device}. Check permissions on the Linux host.")
    if not ADDON.is_file():
        sys.exit(f"Missing {ADDON}. Run bash windows.sh first.")

    # #region share
    prepare_node()
    shutil.copy(ADDON, "stage")
    shutil.copy("hello.cjs", "stage")
    # #endregion

    # Keep the password across restarts. Never put it in the guest share.
    if not Path(".env").exists():
        fd = os.open(".env", os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "w") as env:
            env.write(f"WINDOWS_PASSWORD={secrets.token_hex(12)}\n")
    print("Ready. Run docker compose up -d and open http://127.0.0.1:8006/")


if __name__ == "__main__":
    os.chdir(Path(__file__).resolve().parent)
    if sys.argv[1:] == ["--node-only"]:
        prepare_node()
    elif not sys.argv[1:]:
        prepare_guest()
    else:
        sys.exit("Usage: python3 prepare.py [--node-only]")
