"""Turn saved evaluation results (data/eval/<model>/) into the study's numbers. No model calls.

Ground truth: the dataset teacher's per-question marks for Q21-Q35 (0-2, half marks).
  - blank cell  -> the question was not attempted -> 0   (also reported: numeric cells only)
  - "NC"/"NM"   -> excluded (3 cells)
  - above 2     -> clipped to 2 and counted (a dataset quirk on Q34)
Reported on the TEST split unless --all. QWK uses five categories (0, .5, 1, 1.5, 2).

    .venv/bin/python scripts/analyze.py [--model gemini-3.5-flash-lite] [--all]
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import re
import statistics as st
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "datasets" / "anna-ds-exam"
QS = [f"Q{n}" for n in range(21, 36)]


def teacher(numeric_only: bool) -> tuple[dict[tuple[str, str], float], dict[str, int]]:
    marks, notes = {}, {"blank_as_zero": 0, "excluded": 0, "clipped": 0}
    with open(DATA / "Teacher_manual_marks_Anonymized.csv") as f:
        for r in csv.DictReader(f):
            for q in QS:
                v = r[q[1:]].strip()
                if v == "":
                    if numeric_only:
                        continue
                    notes["blank_as_zero"] += 1
                    marks[(r["Student_ID"], q)] = 0.0
                elif re.fullmatch(r"\d+(\.\d+)?", v):
                    x = float(v)
                    if x > 2:
                        notes["clipped"] += 1
                        x = 2.0
                    marks[(r["Student_ID"], q)] = x
                else:
                    notes["excluded"] += 1
    return marks, notes


def load(model: str, cond: str, run: int | None = None) -> dict[str, dict]:
    base = ROOT / "data" / "eval" / model / cond
    if run:
        base = base / f"run{run}"
    return {json.loads(p.read_text())["script"]: json.loads(p.read_text()) for p in base.glob("Student_*.json")}


def cat(x: float) -> int:
    return max(0, min(4, round(x * 2)))


def qwk(a: list[float], b: list[float], k: int = 5) -> float:
    if not a:
        return float("nan")
    O = [[0] * k for _ in range(k)]
    for x, y in zip(a, b):
        O[cat(x)][cat(y)] += 1
    n = len(a)
    ra = [sum(O[i]) for i in range(k)]
    rb = [sum(O[i][j] for i in range(k)) for j in range(k)]
    num = sum(((i - j) ** 2 / (k - 1) ** 2) * O[i][j] for i in range(k) for j in range(k))
    den = sum(((i - j) ** 2 / (k - 1) ** 2) * ra[i] * rb[j] / n for i in range(k) for j in range(k))
    return 1 - num / den if den else float("nan")


def pearson(a, b):
    if len(a) < 3 or st.pstdev(a) == 0 or st.pstdev(b) == 0:
        return float("nan")
    return st.correlation(a, b)


def spearman(a, b):
    def ranks(v):
        order = sorted(range(len(v)), key=lambda i: v[i])
        r = [0.0] * len(v)
        i = 0
        while i < len(v):
            j = i
            while j + 1 < len(v) and v[order[j + 1]] == v[order[i]]:
                j += 1
            for k in range(i, j + 1):
                r[order[k]] = (i + j) / 2
            i = j + 1
        return r
    return pearson(ranks(a), ranks(b))


def auroc(scores: list[float], positive: list[bool]) -> float:
    pos = [s for s, p in zip(scores, positive) if p]
    neg = [s for s, p in zip(scores, positive) if not p]
    if not pos or not neg:
        return float("nan")
    wins = sum(1.0 if p > q else 0.5 if p == q else 0.0 for p in pos for q in neg)
    return wins / (len(pos) * len(neg))


def items(res: dict[str, dict], truth: dict, scripts: set[str]):
    rows = []
    for sid, r in res.items():
        if sid not in scripts:
            continue
        for g in r["grades"]:
            key = (sid, g["question_id"])
            if key in truth:
                rows.append((sid, g["question_id"], g["marks"], truth[key], g["confidence"], g["answer_found"]))
    return rows


def summarise(name: str, rows) -> dict:
    e = [r[2] for r in rows]
    t = [r[3] for r in rows]
    d = [x - y for x, y in zip(e, t)]
    by = {}
    for sid, _, em, tm, *_ in rows:
        a = by.setdefault(sid, [0.0, 0.0])
        a[0] += em
        a[1] += tm
    te = [v[0] for v in by.values()]
    tt = [v[1] for v in by.values()]
    return {
        "condition": name, "items": len(rows), "scripts": len(by),
        "exact": sum(1 for x in d if abs(x) < 1e-9) / len(d) if d else float("nan"),
        "within_half": sum(1 for x in d if abs(x) <= 0.5 + 1e-9) / len(d) if d else float("nan"),
        "mae": st.mean(abs(x) for x in d) if d else float("nan"),
        "bias": st.mean(d) if d else float("nan"),
        "qwk": qwk(e, t),
        "total_pearson": pearson(te, tt), "total_spearman": spearman(te, tt),
        "total_mae": st.mean(abs(x - y) for x, y in zip(te, tt)) if te else float("nan"),
        "total_bias": st.mean(x - y for x, y in zip(te, tt)) if te else float("nan"),
        # Does low confidence point at the answers that disagree with the teacher by a mark or more?
        "conf_auroc": auroc([1 - r[4] for r in rows], [abs(r[2] - r[3]) >= 1 for r in rows]),
    }


def fmt(x):
    return "n/a" if isinstance(x, float) and math.isnan(x) else (f"{x:.3f}" if isinstance(x, float) else str(x))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="gemini-3.5-flash-lite")
    ap.add_argument("--all", action="store_true", help="all 50 scripts instead of the test split")
    args = ap.parse_args()
    out = ROOT / "data" / "eval" / args.model
    sp = json.loads((out / "split.json").read_text())
    scope = {f"Student_{n}" for n in (sp["dev"] + sp["test"] if args.all else sp["test"])}
    lines = [f"# Evaluation: {args.model} ({'all 50 scripts' if args.all else 'test split, 40 scripts'})", ""]
    for numeric_only in (False, True):
        truth, notes = teacher(numeric_only)
        lines.append(f"## Ground truth: {'teacher numeric marks only' if numeric_only else 'blank = not attempted = 0'}"
                     f"  ({notes})")
        lines.append("| condition | items | scripts | exact | within ½ | MAE | bias | QWK | total r | total ρ | total MAE | total bias | conf AUROC |")
        lines.append("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
        for cond, label in (("A", "A crop (pipeline)"), ("B", "B whole page"), ("C", "C crop, lenient")):
            res = load(args.model, cond)
            if not res:
                continue
            s = summarise(label, items(res, truth, scope))
            lines.append("| " + " | ".join(fmt(s[k]) for k in ("condition", "items", "scripts", "exact", "within_half", "mae",
                                                               "bias", "qwk", "total_pearson", "total_spearman",
                                                               "total_mae", "total_bias", "conf_auroc")) + " |")
        lines.append("")

    # Consistency: A (run 1) and D runs 2, 3 on the dev scripts.
    runs = [load(args.model, "A")] + [load(args.model, "D", r) for r in (2, 3)]
    dev = [f"Student_{n}" for n in sp["dev"]]
    common = [s for s in dev if all(s in r for r in runs)]
    if common:
        same, sds, pair_qwk = 0, [], []
        total = 0
        for s in common:
            per = [{g["question_id"]: g["marks"] for g in r[s]["grades"]} for r in runs]
            for q in QS:
                vals = [p.get(q, 0.0) for p in per]
                total += 1
                same += len(set(vals)) == 1
            sds.append(st.pstdev([sum(p.values()) for p in per]))
        for i in range(3):
            for j in range(i + 1, 3):
                a = [runs[i][s]["grades"] for s in common]
                b = [runs[j][s]["grades"] for s in common]
                xa = [g["marks"] for gs in a for g in gs]
                xb = [g["marks"] for gs in b for g in gs]
                pair_qwk.append(qwk(xa, xb))
        lines += ["## Run-to-run consistency (same model, same scripts, 3 runs)",
                  (f"- scripts: {len(common)} (dev split); answers with identical marks in all 3 runs: "
                   f"{same}/{total} = {same / total:.1%}"),
                  f"- spread of a script's total across runs (mean SD): {st.mean(sds):.2f} marks of 30",
                  (f"- QWK between runs: {', '.join(f'{x:.3f}' for x in pair_qwk)} "
                   f"(human-human in Tonmoy et al. 2026: 0.551 mean, 0.592 best pair)"), ""]

    a = load(args.model, "A")
    if a:
        located = sum(1 for r in a.values() for q in QS if any(x["question_id"] == q for x in r["regions"]))
        secs = [r["seconds"] for r in a.values()]
        lines += ["## Pipeline facts (condition A, all scripts run)",
                  f"- answers located on the page: {located}/{len(a) * len(QS)} = {located / (len(a) * len(QS)):.1%}",
                  f"- time per script: median {st.median(secs):.0f}s, max {max(secs):.0f}s", ""]
    report = "\n".join(lines)
    (out / ("report-all.md" if args.all else "report.md")).write_text(report)
    print(report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
