# Classifier evaluation (FYP)

Offline metrics for the **rule-based** vulnerability classifier
([`app/services/classifier.py`](../app/services/classifier.py)).

## Locked metrics (thesis / viva)

| Role | Metric | Definition |
|------|--------|------------|
| **Primary** | Binary **F1** | On `is_vulnerability` (true/false) vs ground truth. Also report Precision, Recall, and TP/FP/TN/FN. |
| **Secondary** | **Severity accuracy** | Exact match of `severity` (CRITICAL/HIGH/MEDIUM/LOW/INFO) on rows where **ground-truth** `is_vulnerability` is true. |

Dataset for scoring: **VAmPI** labeled seed ([`vampi_labels.csv`](vampi_labels.csv)) — vulnerable-mode positives and secure-mode (or rejected) negatives. Juice Shop can be appended later with the same CSV schema.

Regression floor: **F1 ≥ 0.70** on the committed seed (harness exits non-zero below that).

Latest local run is written to [`last_metrics.json`](last_metrics.json).

## Labeling rules (align with project-idea.md)

| Severity | When |
|----------|------|
| CRITICAL | Auth bypass returning private data; BOLA exposing another user’s PII; privilege escalation (`admin`/`role`) |
| HIGH | Confirmed SQLi/NoSQLi/command injection (error leak or strong timing/baseline delta); clear LFI file contents |
| MEDIUM | XSS reflected unescaped; SSTI evaluated; injection 500 without explicit DB marker; soft baseline deltas |
| LOW | Inconclusive (empty 500, weak signals) |
| INFO | Expected rejection (401/403/404/400/422) or non-vuln public responses — use with `is_vulnerability=false` |

**Negatives (secure mode / false positives):** Prefer rows where the payload is rejected or the response matches a benign baseline. Bare HTTP 200 without DB error, timing, PII, or baseline delta should be labeled **false / INFO**.

## Reproduce

From `backend/` (no live VAmPI required for the seed score):

```bash
.venv/bin/python scripts/eval_classifier.py
.venv/bin/python scripts/eval_classifier.py --verbose
.venv/bin/python scripts/smoke_classifier.py
```

Optional — refresh raw HTTP rows from a running VAmPI (then merge/label into `vampi_labels.csv`):

```bash
# Vulnerable mode (default :5001)
.venv/bin/python scripts/collect_vampi_eval.py --out eval/vampi_raw.csv

# Vuln + secure
.venv/bin/python scripts/collect_vampi_eval.py \
  --vuln-url http://localhost:5001 \
  --secure-url http://localhost:5002 \
  --out eval/vampi_raw.csv
```

## CSV columns

Haris-style collection + Eqan labels (seed file includes both):

`ID, API_Source, Endpoint, Method, Attack_Type, Payload, status_code, response_body, Mode`

plus optional runner context: `baseline_status, baseline_body, elapsed_ms, baseline_elapsed_ms, error`

and labels: `is_vulnerability, severity, reason`

## Classifier signals used in eval

- Status + body leak markers  
- Optional **baseline** comparison (`baseline_status` / `baseline_body`)  
- Optional **timing** (`elapsed_ms` vs `baseline_elapsed_ms`, ≥ 3000 ms delta)  
- **confidence** (0–1) on every label for report narrative — does not change the binary metric  
