"""Extract native frames from a local clip on its source clock, with no FPS conversion."""
import argparse
import csv
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from fractions import Fraction
from pathlib import Path


def extract(video, start, end, origin, dest):
    if not video.is_file():
        raise ValueError("Pass an existing local video file")
    if dest.exists():
        raise FileExistsError(dest)
    if not all(map(math.isfinite, (origin, start, end))) or not 0 <= origin <= start < end:
        raise ValueError("Expected 0 <= clip-origin <= start < end, in source seconds")
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise ValueError("ffmpeg must be on PATH")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent, prefix=".frames-") as tmp:
        out = Path(tmp)
        # Decoding from the start avoids keyframe seek and VFR rounding errors.
        vf = f"setpts=PTS-STARTPTS,trim=start={start-origin:.9f}:end={end-origin:.9f},showinfo"
        cmd = [ffmpeg, "-nostdin", "-hide_banner", "-nostats", "-loglevel", "info",
               "-protocol_whitelist", "file", "-i", str(video.resolve()), "-map", "0:v:0", "-an", "-sn", "-dn",
               "-vf", vf, "-fps_mode", "passthrough", "-start_number", "0", "f%06d.png"]
        result = subprocess.run(cmd, cwd=out, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
        if result.returncode:
            raise ValueError(result.stderr[-1000:])
        clock = None
        rows = []
        for line in result.stderr.splitlines():
            if "showinfo" not in line:
                continue
            base = re.search(r"config in time_base:\s*(\d+/\d+)", line)
            if base:
                clock = Fraction(base[1])
            frame = re.search(r"\bn:\s*(\d+)\s+pts:\s*(-?\d+)", line)
            if frame:
                n, pts = map(int, frame.groups())
                if not clock or n != len(rows):
                    raise ValueError("Unexpected timestamp sequence, check stream changes")
                rel = pts * clock
                name = f"f{n:06d}.png"
                if not (out / name).is_file() or (rows and rel <= rows[-1][-1]):
                    raise ValueError("Missing frame or non-increasing PTS")
                rows.append((name, n, pts, str(clock), rel))
        if not rows or len(rows) != len(list(out.glob("f*.png"))):
            raise ValueError("Empty window or inconsistent frame count, verify clip origin and timestamps")
        with (out / "frames.csv").open("w", newline="", encoding="utf-8-sig") as f:
            writer = csv.writer(f)
            writer.writerow(["file","window_index","pts_relative","time_base","clip_s","source_s","x_px","y_px","visibility","event"])
            for name, n, pts, tb, rel in rows:
                writer.writerow([name,n,pts,tb,f"{float(rel):.9f}",f"{float(rel)+origin:.9f}","","","",""])
        meta = {"file": video.name, "clip_origin_s": origin, "requested_s": [start,end],
                "frames": len(rows), "first_s": origin+float(rows[0][-1]), "last_s": origin+float(rows[-1][-1])}
        (out / "window.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        if dest.exists():
            raise FileExistsError(dest)
        out.rename(dest)
        return meta


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("video", type=Path)
    p.add_argument("--start", type=float, required=True)
    p.add_argument("--end", type=float, required=True)
    p.add_argument("--clip-origin", type=float, default=0.0)
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    try:
        print(json.dumps(extract(args.video, args.start, args.end, args.clip_origin, args.out)))
    except (OSError, ValueError) as e:
        sys.exit(f"frames: {e}")
