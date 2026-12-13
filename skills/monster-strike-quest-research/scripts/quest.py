"""Create a local Monster Strike research folder or compare recorded event orders."""
import argparse
import json
import math
import sys
from collections import Counter
from pathlib import Path

if __package__:
    from .profiles import Contract, PROFILES
else:
    from profiles import Contract, PROFILES


def read_jsonl(file):
    seen = set()
    with file.open(encoding="utf-8-sig") as f:
        for n, line in enumerate(f, 1):
            if not line.strip():
                continue
            row = json.loads(line)
            key = row.get("id") if isinstance(row, dict) else None
            if not isinstance(key, str) or not key.strip() or key in seen:
                raise ValueError(f"{file}:{n} missing/duplicate id {key!r}")
            seen.add(key)
            yield row


def number(x):
    return type(x) in (int, float) and math.isfinite(x)


def emit(data, dest):
    txt = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    if dest:
        with dest.open("x", encoding="utf-8") as f:
            f.write(txt)
    else:
        sys.stdout.buffer.write(txt.encode("utf-8"))


def init(root, name, extensions=None):
    manifest = {"schema": 2, "quest": name, "aliases": [], "sources": {}, "phases": {},
                "rules": [], "extensions": extensions if extensions is not None else []}
    Contract(manifest)
    if not name.strip():
        raise ValueError("Missing quest name")
    template = Path(__file__).resolve().parents[1] / "assets" / "mechanics-review.md"
    review = template.read_bytes()
    root.mkdir(parents=True, exist_ok=False)
    (root / "mechanics-review.md").write_bytes(review)
    emit(manifest, root / "quest.json")
    for file in ("shots.jsonl", "predictions.jsonl", "legs.jsonl"):
        (root / file).touch(exist_ok=False)


def events(item):
    seq = item["events"]
    if not isinstance(seq, list) or any(not isinstance(t, str) or not t.strip() for t in seq):
        raise ValueError(f"{item['id']} events must be ordered, readable tokens")
    return seq


def audit(root, prediction_file=None):
    manifest = json.loads((root / "quest.json").read_text(encoding="utf-8-sig"))
    contract = Contract(manifest)
    if not isinstance(manifest["quest"], str) or not manifest["quest"].strip():
        raise ValueError("Invalid quest manifest")
    sources, phases = manifest["sources"], manifest["phases"]
    if not isinstance(phases, dict) or not isinstance(sources, dict) or not isinstance(manifest["rules"], list):
        raise ValueError("Expected phase and source maps and a list of rules")
    for rule in manifest["rules"]:
        refs = rule["sources"]
        if not contract.legacy and (not isinstance(refs, list) or not refs):
            raise ValueError("A rule needs a list of sources")
        if rule["phase"] not in phases or any(k not in sources for k in refs):
            raise ValueError("Rule with unknown phase or source")
    groups, origins, splits = {}, {}, {}
    for key, src in sources.items():
        group = src["origin"]
        if not group or not src["url"] or (not contract.legacy and
                not all(isinstance(v, str) and v.strip() for v in (group, src["url"]))):
            raise ValueError(f"{key} needs origin and URL or local file")
        if origins.setdefault(src["url"], group) != group:
            raise ValueError(f"{key} inconsistent origin for identical URL")
        split = src.get("split", "research")
        if split not in ("fit", "validation", "test", "research"):
            raise ValueError(f"{key} invalid split")
        if split != "research" and splits.setdefault(group, split) != split:
            raise ValueError(f"{group} appears across data splits")
        groups[key] = group

    predicted = {row["id"]: row for row in read_jsonl(prediction_file or root / "predictions.jsonl")}
    for pred in predicted.values():
        contract.validate(pred)
    stats, diffs, excluded = {}, [], {}
    review = Counter()
    used = set()
    unknown = Counter()
    for row in read_jsonl(root / "shots.jsonl"):
        key, phase, src = row["id"], row["phase"], row["source"]
        if phase not in phases or src not in sources:
            raise ValueError(f"{key} unknown phase/source")
        start, end = row["start_s"], row.get("end_s")
        if not number(start) or start < 0 or (end is not None and (not number(end) or end < start)):
            raise ValueError(f"{key} invalid source times")
        contract.validate(row, unknown)
        if row.get("kill") is not None and type(row["kill"]) is not bool:
            raise ValueError(f"{key} kill must be true, false or null")
        if row.get("kill") is None:
            unknown["kill"] += 1
        pred = predicted.pop(key, None)
        status = row["review"]
        if status not in ("candidate", "frames", "unclear"):
            raise ValueError(f"{key} invalid review state")
        review[status] += 1
        used.add(groups[src])
        if status != "frames":
            excluded[key] = status
            continue
        evidence = row.get("evidence")
        if not evidence or (not contract.legacy and
                            (not isinstance(evidence, str) or not evidence.strip())):
            raise ValueError(f"{key} missing frame evidence")
        comparison = contract.comparison(row)
        scope = comparison.scope
        actual = events(row)
        if not actual:
            raise ValueError(f"{key} no readable sequence. Use review=unclear")
        if comparison.family and comparison.endpoint(actual) != len(actual) - 1:
            raise ValueError(f"{key} must end at the first {comparison.family} event")
        if scope == "turn" and end is None:
            raise ValueError(f"{key} complete turn needs stop time")
        if pred is None:
            excluded[key] = "no_prediction"
            continue
        if pred["phase"] != phase or contract.comparison(pred) != comparison:
            raise ValueError(f"{key} incomparable phase or scope")
        guess = events(pred)
        if scope == "prefix":
            guess = guess[:len(actual)]
        elif comparison.family:
            first = comparison.endpoint(guess)
            if first is not None:
                guess = guess[:first+1]
        split = sources[src].get("split", "research")
        bucket = stats.setdefault((phase, scope, split, comparison.family), Counter())
        bucket["tested"] += 1
        bucket["matched"] += int(guess == actual)
        if comparison.family:
            bucket[comparison.metric] += int(bool(guess) and guess[-1] == actual[-1])
        if actual != guess:
            i = next((i for i, (a, b) in enumerate(zip(actual, guess)) if a != b), min(len(actual), len(guess)))
            diffs.append({"id": key, "step": i+1, "observed": actual[i] if i < len(actual) else None,
                          "predicted": guess[i] if i < len(guess) else None})
    if predicted:
        raise ValueError(f"Unknown prediction ids: {list(predicted)}")
    scores = []
    for (phase, scope, split, family), counts in sorted(stats.items()):
        score = {"phase": phase, "scope": scope, "split": split}
        if scope == "until":
            score["until"] = family
        scores.append({**score, **counts})
    return {"quest": manifest["quest"], "source_entries": len(sources), "shot_origins": len(used),
            "reviews": dict(review), "unknown": dict(unknown),
            "sequence_scores": scores,
            "first_differences": diffs, "unscored": excluded}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="mode", required=True)
    start = sub.add_parser("init")
    start.add_argument("folder", type=Path)
    start.add_argument("--name", required=True)
    start.add_argument("--extension", action="append", choices=sorted(PROFILES),
                       help="Enable a registered field group (schema 2, repeatable)")
    check = sub.add_parser("audit")
    check.add_argument("folder", type=Path)
    check.add_argument("--predictions", type=Path)
    check.add_argument("--out", type=Path)
    a = parser.parse_args()
    if a.mode == "init":
        init(a.folder, a.name, a.extension)
    else:
        emit(audit(a.folder, a.predictions), a.out)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError) as exc:
        sys.exit(f"quest: {exc}")
