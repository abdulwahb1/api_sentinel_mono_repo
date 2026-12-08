"""
Offline evaluation harness for the rule-based classifier.

Primary metric: binary Precision / Recall / F1 on is_vulnerability.
Secondary metric: severity exact-match accuracy on true positives
  (rows where ground-truth is_vulnerability is true).

Reads the classifier smoke-seed CSV (default: eval/classifier_smoke_seed.csv).
This is NOT the FYP training dataset — see eval/dataset_summary.json and
eval/README.md for the real multi-app CodeT5+ data (832 clean / 4494 train).

Exit code 1 if F1 falls below --floor (default 0.70).

Usage (from backend/):

    .venv/bin/python scripts/eval_classifier.py
    .venv/bin/python scripts/eval_classifier.py --csv eval/classifier_smoke_seed.csv
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


SEVERITIES = ("CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO")


def _parse_bool(raw: str) -> bool:
    return str(raw).strip().lower() in ("1", "true", "yes", "y", "t")


def _optional_int(raw: str) -> Optional[int]:
    s = str(raw or "").strip()
    if not s:
        return None
    try:
        return int(float(s))
    except ValueError:
        return None


def _optional_float(raw: str) -> Optional[float]:
    s = str(raw or "").strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _unescape_body(raw: str) -> str:
    return str(raw or "").replace("\\n", "\n")


def row_to_finding(row: Dict[str, str]) -> Dict[str, Any]:
    finding: Dict[str, Any] = {
        "endpoint": f"{row.get('Method', 'GET')} {row.get('Endpoint', '')}",
        "attack_type": row.get("Attack_Type") or row.get("attack_type") or "",
        "payload": row.get("Payload") or row.get("payload") or "",
        "status_code": _optional_int(row.get("status_code", "")),
        "response_body": _unescape_body(row.get("response_body", "")),
        "error": (row.get("error") or "").strip() or None,
    }
    # status_code 0 with empty body often means connectivity — leave as-is
    if finding["status_code"] is None:
        finding["status_code"] = 0

    bs = _optional_int(row.get("baseline_status", ""))
    if bs is not None:
        finding["baseline_status"] = bs
    bb = row.get("baseline_body", "")
    if str(bb).strip():
        finding["baseline_body"] = _unescape_body(bb)

    em = _optional_float(row.get("elapsed_ms", ""))
    if em is not None:
        finding["elapsed_ms"] = em
    bem = _optional_float(row.get("baseline_elapsed_ms", ""))
    if bem is not None:
        finding["baseline_elapsed_ms"] = bem

    return finding


def load_labeled_rows(path: Path) -> List[Dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        rows = list(reader)
    if not rows:
        raise SystemExit(f"No rows in {path}")
    required = {"Attack_Type", "status_code", "is_vulnerability", "severity"}
    # Allow lowercase variants
    fields = set(rows[0].keys())
    missing = []
    for req in required:
        if req not in fields and req.lower() not in {f.lower() for f in fields}:
            missing.append(req)
    if missing:
        raise SystemExit(f"CSV missing columns: {missing}")
    return rows


def compute_metrics(
    pairs: List[Tuple[bool, bool, str, str]],
) -> Dict[str, Any]:
    """pairs: (gt_vuln, pred_vuln, gt_sev, pred_sev)"""
    tp = fp = tn = fn = 0
    sev_correct = 0
    sev_total = 0

    for gt_vuln, pred_vuln, gt_sev, pred_sev in pairs:
        if gt_vuln and pred_vuln:
            tp += 1
        elif not gt_vuln and pred_vuln:
            fp += 1
        elif not gt_vuln and not pred_vuln:
            tn += 1
        else:
            fn += 1

        # Secondary: severity accuracy on ground-truth positives only
        if gt_vuln:
            sev_total += 1
            if pred_vuln and pred_sev.upper() == gt_sev.upper():
                sev_correct += 1

    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (
        (2 * precision * recall / (precision + recall))
        if (precision + recall)
        else 0.0
    )
    sev_acc = sev_correct / sev_total if sev_total else 0.0

    return {
        "primary_metric": "binary_f1",
        "secondary_metric": "severity_accuracy_on_gt_positives",
        "n": len(pairs),
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "severity_accuracy": round(sev_acc, 4),
        "severity_correct": sev_correct,
        "severity_total_gt_positives": sev_total,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate classifier vs labeled CSV")
    parser.add_argument(
        "--csv",
        default="",
        help="Classifier smoke-seed CSV (default: eval/classifier_smoke_seed.csv)",
    )
    parser.add_argument(
        "--out",
        default="",
        help="Optional JSON metrics output path",
    )
    parser.add_argument(
        "--floor",
        type=float,
        default=0.70,
        help="Minimum F1 required for exit 0 (default 0.70)",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Print per-row mismatches",
    )
    args = parser.parse_args()

    backend = Path(__file__).resolve().parent.parent
    sys.path.insert(0, str(backend))

    from app.services.classifier import classify_results

    csv_path = (
        Path(args.csv) if args.csv else backend / "eval" / "classifier_smoke_seed.csv"
    )
    rows = load_labeled_rows(csv_path)

    findings = [row_to_finding(r) for r in rows]
    out = classify_results({"status": "ok", "findings": findings, "meta": {}})

    pairs: List[Tuple[bool, bool, str, str]] = []
    mismatches: List[Dict[str, Any]] = []

    for i, row in enumerate(rows):
        gt_vuln = _parse_bool(row.get("is_vulnerability", ""))
        gt_sev = (row.get("severity") or "INFO").strip().upper()
        pred = out["findings"][i]
        pred_vuln = bool(pred.get("is_vulnerability"))
        pred_sev = str(pred.get("severity") or "INFO").upper()
        pairs.append((gt_vuln, pred_vuln, gt_sev, pred_sev))

        if gt_vuln != pred_vuln or (gt_vuln and gt_sev != pred_sev):
            mismatches.append(
                {
                    "id": row.get("ID"),
                    "attack": row.get("Attack_Type"),
                    "mode": row.get("Mode"),
                    "gt_vuln": gt_vuln,
                    "pred_vuln": pred_vuln,
                    "gt_sev": gt_sev,
                    "pred_sev": pred_sev,
                    "reason": pred.get("reason"),
                }
            )

    metrics = compute_metrics(pairs)
    metrics["csv"] = str(csv_path)
    metrics["f1_floor"] = args.floor
    metrics["pass"] = metrics["f1"] >= args.floor

    print("=== Classifier smoke-seed evaluation (NOT the FYP training set) ===")
    print(f"CSV: {csv_path}")
    print(f"N:   {metrics['n']}")
    print()
    print("Primary — binary is_vulnerability:")
    print(f"  TP={metrics['tp']}  FP={metrics['fp']}  TN={metrics['tn']}  FN={metrics['fn']}")
    print(
        f"  Precision={metrics['precision']:.4f}  "
        f"Recall={metrics['recall']:.4f}  "
        f"F1={metrics['f1']:.4f}"
    )
    print()
    print("Secondary — severity accuracy on GT positives:")
    print(
        f"  {metrics['severity_correct']}/{metrics['severity_total_gt_positives']} "
        f"= {metrics['severity_accuracy']:.4f}"
    )
    print()
    print(f"Floor: F1 >= {args.floor} → {'PASS' if metrics['pass'] else 'FAIL'}")

    if args.verbose and mismatches:
        print(f"\nMismatches ({len(mismatches)}):")
        for m in mismatches:
            print(
                f"  {m['id']} {m['attack']} mode={m['mode']} "
                f"gt=({m['gt_vuln']},{m['gt_sev']}) "
                f"pred=({m['pred_vuln']},{m['pred_sev']}) "
                f"| {str(m['reason'])[:70]}"
            )

    out_path = Path(args.out) if args.out else backend / "eval" / "last_metrics.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {**metrics, "mismatches": mismatches}
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"\nWrote {out_path}")

    return 0 if metrics["pass"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
