"""Rebuild player sites without copying research material into the web root."""
import argparse
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "src"
BUILDER = ROOT / "skills/monster-strike-quest-research/scripts/build_site.py"


def run(*args):
    subprocess.run([sys.executable, "-B", *map(str, args)], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare without modifying the sites")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        folder = Path(work)
        first = folder / "philosophia"
        first.mkdir()
        for name in ["build_portable.py", "index.html", "style.css", "app.js", "engine.js",
                     "stages.js", "boards-early.js", "boards-late.js", "stage-calibration.js"]:
            shutil.copyfile(SOURCE / "philosophia" / name, first / name)
        run(first / "build_portable.py")
        second = folder / "abpisher"
        run(BUILDER, SOURCE / "abpisher", "--out", second)
        third = folder / "water-ex"
        run(SOURCE / "water-ex" / "build.py", third)
        for index, page in enumerate([first / "open.html", second / "index.html", third / "index.html"], 1):
            target = ROOT / "sites" / "ms" / str(index) / "index.html"
            data = page.read_text(encoding="utf-8").encode("utf-8")
            if args.check:
                if not target.is_file() or target.read_bytes() != data:
                    sys.exit(f"Outdated {target.name} for ms/{index}. Run python tools/build.py")
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
            print(f"{'Verified' if args.check else 'Built'} ms/{index} ({len(data)} bytes)")


if __name__ == "__main__":
    main()
