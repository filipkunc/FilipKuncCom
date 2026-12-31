"""Refresh the article's source excerpts and web assets from one IronJump commit."""

import argparse
import json
import shutil
import subprocess
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path, help="Local IronJump Git checkout")
    parser.add_argument("--check", action="store_true", help="Report differences without writing")
    args = parser.parse_args()
    upstream = json.loads((ROOT / "upstream.json").read_text())
    revision = upstream["revision"]
    with tempfile.TemporaryDirectory() as work:
        source = Path(work)
        # Rebuild the published revision, even if the developer is currently
        # experimenting with different physics in their IronJump checkout.
        archive = subprocess.check_output([
            "git", "-C", args.checkout, "archive", revision,
            "Blood", "IronJump/XLevels/Converted", "Rust/src/levels.rs",
            "IronJump/Images/levelatlas.png", "IronJump/Images/atlas/ball.png", "LICENSE.TXT",
        ])
        subprocess.run(["tar", "-xf", "-"], input=archive, cwd=source, check=True)
        port = source / "Blood"
        subprocess.run(["node", "build.mjs"], cwd=port, check=True)

        files = {
            **upstream["sources"],
            "LICENSE.TXT": "build/LICENSE.TXT",
            "ironjump.wasm": "build/ironjump.wasm",
            "assets/levels.json": "build/levels.json",
            "assets/levelatlas.png": "build/levelatlas.png",
            "assets/ball.png": "build/ball.png",
        }
        changed = []
        for local, original in files.items():
            dest, src = ROOT / local, port / original
            if dest.is_file() and dest.read_bytes() == src.read_bytes():
                continue
            changed.append(local)
            if not args.check:
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, dest)

        if changed and args.check:
            raise SystemExit("Different from IronJump " + revision + "\n" + "\n".join(changed))
        print(f"IronJump {revision} matches {len(files)} files ({len(changed)} updated).")


if __name__ == "__main__":
    main()
