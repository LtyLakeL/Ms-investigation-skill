"""Finite straight-leg comparisons in square pixels. Radii include the ball."""
import argparse
import math
import sys
from pathlib import Path
from quest import emit, number, read_jsonl


def pair(values):
    if not isinstance(values, list) or len(values) != 2 or not all(map(number, values)):
        raise ValueError("Expected a finite coordinate pair")
    return values


def test_leg(row):
    a, b = row["points_px"]
    x, y = pair(a)
    u, v = pair(b)
    cx, cy = pair(row["center_px"])
    scale = row["px_per_unit"]
    truth = row["observed_hit"]
    if truth is not None and type(truth) is not bool:
        raise ValueError("observed_hit must be true, false or null")
    if not number(scale) or scale <= 0 or (x == u and y == v):
        raise ValueError("Invalid scale or zero-length segment")
    dx, dy = (u-x)/scale, (v-y)/scale
    x, y = (x-cx)/scale, (y-cy)/scale

    def foot(rx, ry):
        t = -(x*dx/rx**2 + y*dy/ry**2) / ((dx/rx)**2 + (dy/ry)**2)
        return max(0.0, min(1.0, t))

    t = foot(1, 1)
    dist = math.hypot(x+t*dx, y+t*dy)
    models = {}
    if not row["effective_axes"]:
        raise ValueError("No model to compare")
    for name, axes in row["effective_axes"].items():
        rx, ry = pair(axes)
        if min(rx, ry) <= 0:
            raise ValueError("Effective semiaxes must be positive")
        f = foot(rx, ry)
        rho = math.hypot((x+f*dx)/rx, (y+f*dy)/ry)
        hit = rho <= 1.0 + 1e-12
        # Conservative bound for a one-pixel translation, not a confidence level.
        models[name] = {"hit": hit, "t": f, "ratio": rho, "endpoint": f in (0,1),
                        "within_1px_bound": abs(1-rho)*min(rx,ry)*scale <= 1+1e-10,
                        "matches": None if truth is None else hit == truth}
    return {k: row[k] for k in ("id","source","phase","target","observed_hit")} | {
        "distance": dist, "models": models,
        "disagree": len({v["hit"] for v in models.values()}) > 1}


def run(path):
    comparisons, groups = [], {}
    for row in read_jsonl(path):
        try:
            result = test_leg(row)
        except (KeyError, TypeError, ValueError) as exc:
            raise ValueError(f"{row['id']}: {exc}") from exc
        comparisons.append(result)
        for name, v in result["models"].items():
            key = (result["phase"], result["target"], name, tuple(row["effective_axes"][name]))
            group = groups.setdefault(key, {"tested":0, "matched":0, "unknown":0, "hits":[], "misses":[]})
            if v["matches"] is None:
                group["unknown"] += 1
                continue
            group["tested"] += 1
            group["matched"] += int(v["matches"])
            group["hits" if result["observed_hit"] else "misses"].append(result["distance"])
    scores = []
    for (phase,target,model,axes), g in groups.items():
        hits, misses = g.pop("hits"), g.pop("misses")
        if axes[0] == axes[1] and hits and misses:
            g["max_hit"] = max(hits)
            g["min_miss"] = min(misses)
            g["radius_separable"] = max(hits) < min(misses)
        scores.append(dict(phase=phase,target=target,model=model,axes=axes,**g))
    return {"scores":scores, "legs":comparisons}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("legs", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    try:
        emit(run(args.legs),args.out)
    except (OSError, KeyError, TypeError, ValueError) as err:
        sys.exit(f"grazes: {err}")
