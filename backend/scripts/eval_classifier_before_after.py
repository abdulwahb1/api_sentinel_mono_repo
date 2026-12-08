"""
Before/after evaluation of the rule-based classifier on the real clean dataset.

Compares legacy heuristics (pre-upgrade) vs current classifier.py on
eval/dataset_clean.csv (832 multi-app rows).

Writes:
  eval/classifier_before_after.json
  eval/classifier_before_after.csv  (per-row preds)

Usage (from backend/):

    .venv/bin/python scripts/eval_classifier_before_after.py
    .venv/bin/python scripts/eval_classifier_before_after.py --csv eval/dataset_clean.csv
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


def _parse_bool(raw: str) -> bool:
    return str(raw).strip().lower() in ("1", "true", "yes", "y", "t")


def _norm_sev(raw: str) -> str:
    s = str(raw or "").strip().upper()
    if s in ("NONE", "N/A", "NA", ""):
        return "INFO"
    aliases = {
        "CRIT": "CRITICAL",
        "CRITICAL": "CRITICAL",
        "HIGH": "HIGH",
        "MED": "MEDIUM",
        "MEDIUM": "MEDIUM",
        "LOW": "LOW",
        "INFO": "INFO",
        "INFORMATIONAL": "INFO",
    }
    return aliases.get(s, s if s in ("CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO") else "INFO")


def _norm_attack(raw: str) -> str:
    key = str(raw or "").upper().strip()
    aliases = {
        "SQLI": "SQL_INJECTION",
        "SQL_INJECTION": "SQL_INJECTION",
        "NOSQLI": "NOSQL_INJECTION",
        "NOSQL_INJECTION": "NOSQL_INJECTION",
        "XSS": "XSS",
        "BROKEN_AUTH": "BROKEN_AUTH",
        "BROKEN_AUTHENTICATION": "BROKEN_AUTH",
        "MASS_ASSIGNMENT": "MASS_ASSIGNMENT",
        "BOLA": "BOLA",
        "IDOR": "BOLA",
        "SSTI": "SSTI",
        "LFI": "LFI",
        "COMMAND_INJECTION": "COMMAND_INJECTION",
        "CMD_INJECTION": "COMMAND_INJECTION",
        "INVALID_ID": "INVALID_ID",
        "INVALID_INPUT": "INVALID_ID",
        "RATE_LIMIT": "RATE_LIMITING",
        "RATE_LIMITING": "RATE_LIMITING",
        "SSRF": "SSRF",
    }
    return aliases.get(key, key)


def _optional_int(raw: Any) -> int:
    try:
        return int(float(str(raw).strip() or 0))
    except ValueError:
        return 0


def row_to_finding(row: Dict[str, str]) -> Dict[str, Any]:
    method = row.get("method") or row.get("Method") or "GET"
    endpoint = row.get("endpoint") or row.get("Endpoint") or ""
    return {
        "endpoint": f"{method} {endpoint}",
        "attack_type": _norm_attack(row.get("attack_type") or row.get("Attack_Type") or ""),
        "injection_point": row.get("injection_point") or row.get("Injection_Point") or "",
        "payload": row.get("payload") or row.get("Payload") or "",
        "status_code": _optional_int(row.get("status_code")),
        "response_body": str(row.get("response_body") or ""),
        "error": (row.get("error") or "").strip() or None,
    }


def load_legacy_classify_results():
    """Load classifier snapshot from commit e91e068 (pre-upgrade)."""
    import importlib.util

    backend = Path(__file__).resolve().parent.parent
    snap = backend / "eval" / "legacy_classifier_snapshot.py"
    spec = importlib.util.spec_from_file_location("legacy_classifier_snapshot", snap)
    if spec is None or spec.loader is None:
        raise SystemExit(f"Cannot load {snap}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.classify_results


def metrics(
    pairs: List[Tuple[bool, bool, str, str]],
) -> Dict[str, Any]:
    tp = fp = tn = fn = 0
    sev_ok = sev_tot = 0
    for gt_v, pred_v, gt_s, pred_s in pairs:
        if gt_v and pred_v:
            tp += 1
        elif not gt_v and pred_v:
            fp += 1
        elif not gt_v and not pred_v:
            tn += 1
        else:
            fn += 1
        if gt_v:
            sev_tot += 1
            if pred_v and pred_s == gt_s:
                sev_ok += 1
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0
    return {
        "n": len(pairs),
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "severity_accuracy": round(sev_ok / sev_tot, 4) if sev_tot else 0.0,
        "severity_correct": sev_ok,
        "severity_total_gt_positives": sev_tot,
    }


def by_attack(
    rows_meta: List[Tuple[str, bool, bool]],
) -> Dict[str, Dict[str, float]]:
    """attack -> {precision, recall, f1, n, fp} from (attack, gt, pred)."""
    buckets: Dict[str, List[Tuple[bool, bool]]] = defaultdict(list)
    for attack, gt, pred in rows_meta:
        buckets[attack].append((gt, pred))
    out: Dict[str, Dict[str, float]] = {}
    for attack, pairs in sorted(buckets.items()):
        tp = sum(1 for g, p in pairs if g and p)
        fp = sum(1 for g, p in pairs if not g and p)
        fn = sum(1 for g, p in pairs if g and not p)
        n = len(pairs)
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
        out[attack] = {
            "n": n,
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1": round(f1, 4),
        }
    return out


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", default="", help="Labeled clean CSV")
    parser.add_argument("--out-dir", default="", help="Output directory")
    args = parser.parse_args()

    backend = Path(__file__).resolve().parent.parent
    sys.path.insert(0, str(backend))

    from app.services.classifier import classify_results

    legacy_classify_results = load_legacy_classify_results()

    csv_path = Path(args.csv) if args.csv else backend / "eval" / "dataset_clean.csv"
    out_dir = Path(args.out_dir) if args.out_dir else backend / "eval"
    out_dir.mkdir(parents=True, exist_ok=True)

    with csv_path.open(newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    if not rows:
        raise SystemExit(f"No rows in {csv_path}")

    findings = [row_to_finding(r) for r in rows]
    # Fresh copies so legacy/current mutations cannot interfere
    legacy_out = legacy_classify_results(
        {"status": "ok", "findings": [dict(f) for f in findings], "meta": {}}
    )
    current = classify_results(
        {"status": "ok", "findings": [dict(f) for f in findings], "meta": {}}
    )

    before_pairs: List[Tuple[bool, bool, str, str]] = []
    after_pairs: List[Tuple[bool, bool, str, str]] = []
    before_by: List[Tuple[str, bool, bool]] = []
    after_by: List[Tuple[str, bool, bool]] = []
    detail_rows: List[Dict[str, Any]] = []

    src_counter = Counter()
    for i, row in enumerate(rows):
        gt_vuln = _parse_bool(row.get("is_vulnerability", ""))
        gt_sev = _norm_sev(row.get("severity", ""))
        attack = findings[i]["attack_type"]
        src = row.get("api_source") or row.get("API_Source") or "?"
        src_counter[src] += 1

        leg = legacy_out["findings"][i]
        cur = current["findings"][i]
        pred_b = bool(leg["is_vulnerability"])
        pred_a = bool(cur["is_vulnerability"])
        sev_b = _norm_sev(leg["severity"])
        sev_a = _norm_sev(cur.get("severity", "INFO"))

        before_pairs.append((gt_vuln, pred_b, gt_sev, sev_b))
        after_pairs.append((gt_vuln, pred_a, gt_sev, sev_a))
        before_by.append((attack, gt_vuln, pred_b))
        after_by.append((attack, gt_vuln, pred_a))

        detail_rows.append(
            {
                "api_source": src,
                "endpoint": findings[i]["endpoint"],
                "attack_type": attack,
                "gt_vuln": gt_vuln,
                "gt_severity": gt_sev,
                "before_vuln": pred_b,
                "before_severity": sev_b,
                "after_vuln": pred_a,
                "after_severity": sev_a,
                "after_confidence": cur.get("confidence"),
                "improved": (pred_b != gt_vuln and pred_a == gt_vuln),
                "regressed": (pred_b == gt_vuln and pred_a != gt_vuln),
            }
        )

    before_m = metrics(before_pairs)
    after_m = metrics(after_pairs)
    improved = sum(1 for d in detail_rows if d["improved"])
    regressed = sum(1 for d in detail_rows if d["regressed"])

    payload = {
        "csv": str(csv_path),
        "n": len(rows),
        "api_sources": dict(src_counter),
        "gt_positives": sum(1 for r in rows if _parse_bool(r.get("is_vulnerability", ""))),
        "gt_negatives": sum(1 for r in rows if not _parse_bool(r.get("is_vulnerability", ""))),
        "before": before_m,
        "after": after_m,
        "delta": {
            "precision": round(after_m["precision"] - before_m["precision"], 4),
            "recall": round(after_m["recall"] - before_m["recall"], 4),
            "f1": round(after_m["f1"] - before_m["f1"], 4),
            "severity_accuracy": round(
                after_m["severity_accuracy"] - before_m["severity_accuracy"], 4
            ),
            "fp": after_m["fp"] - before_m["fp"],
            "fn": after_m["fn"] - before_m["fn"],
        },
        "rows_fixed": improved,
        "rows_regressed": regressed,
        "by_attack_before": by_attack(before_by),
        "by_attack_after": by_attack(after_by),
        "legacy_snapshot": "eval/legacy_classifier_snapshot.py (git e91e068)",
        "upgrades": [
            "Baseline-aware classification (optional baseline_status/body)",
            "Time-based SQLi / command injection via elapsed_ms vs baseline",
            "Confidence score (0–1) on every label",
            "PII/privilege-aware CRITICAL escalation for auth/BOLA",
            "Tighter XSS (ignore HTML-entity-only reflections)",
            "Extra attack types: SSRF, XXE, information disclosure, privilege escalation alias",
            "Rate-limit single-probe 2xx → MEDIUM when burst_stats absent",
        ],
    }

    json_path = out_dir / "classifier_before_after.json"
    json_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    csv_out = out_dir / "classifier_before_after_rows.csv"
    with csv_out.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(detail_rows[0].keys()))
        w.writeheader()
        w.writerows(detail_rows)

    print("=== Classifier before/after on clean dataset ===")
    print(f"CSV: {csv_path}")
    print(f"N:   {len(rows)}  sources={dict(src_counter)}")
    print()
    print("BEFORE (legacy):")
    print(
        f"  TP={before_m['tp']} FP={before_m['fp']} TN={before_m['tn']} FN={before_m['fn']}  "
        f"P={before_m['precision']:.4f} R={before_m['recall']:.4f} F1={before_m['f1']:.4f}  "
        f"sev={before_m['severity_accuracy']:.4f}"
    )
    print("AFTER (upgraded):")
    print(
        f"  TP={after_m['tp']} FP={after_m['fp']} TN={after_m['tn']} FN={after_m['fn']}  "
        f"P={after_m['precision']:.4f} R={after_m['recall']:.4f} F1={after_m['f1']:.4f}  "
        f"sev={after_m['severity_accuracy']:.4f}"
    )
    print()
    print(
        f"Delta F1={payload['delta']['f1']:+.4f}  "
        f"Precision={payload['delta']['precision']:+.4f}  "
        f"FP={payload['delta']['fp']:+d}  "
        f"rows_fixed={improved}  rows_regressed={regressed}"
    )
    print(f"Wrote {json_path}")
    print(f"Wrote {csv_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
