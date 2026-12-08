# Evaluation — dataset, CodeT5+, classifier

**Agent sync (read first):**  
`~/Projects/fydp_training_dataset/md-files/HANDOFF-to-api-sentinel-agent.md`

```
SYNC: clean=832 train=4494 val=83 model=Oct27-SHA model_eval=100/31.3/60.2/12.0 classifier_n=832
```

**Primary FYP story (thesis / viva):** multi-app cleaned data + fine-tuned
**CodeT5+** test-case generator + classifier CM on **832** clean labels.

**Secondary:** `classifier_smoke_seed.csv` (**60** rows) — unit-test / smoke
only. Never cite as FYP dataset or primary CM.

Canonical training repo: `~/Projects/fydp_training_dataset`  
App weights: `backend/models/codet5p-apisentinel` (copied from train; do not retrain here).

**Do not:** run classifier CM on `train.jsonl` · treat smoke 60 as thesis · retrain CodeT5+ in this repo.

---

## 1. Real dataset (CodeT5+ training)

| Stage | Rows / pairs | File |
|-------|----------------|------|
| Raw combined | **1,226** | training repo `data/combine_raw.csv` |
| Cleaned | **832** | [`dataset_clean.csv`](dataset_clean.csv) |
| Train (real) | **749** | training repo `data/train_real.jsonl` |
| Train (**augmented**) | **4,494** | training repo `data/train.jsonl` |
| Val (real only) | **83** | training repo `data/val.jsonl` |

**Sources in clean data:** JuiceShop 381 · VAmPI 205 · Crapi 95 · Vapi 90 · DVR 61  

**Modes:** secure 498 · vulnerable 334  

**Augmentation (applied):** path surface variants, prompt paraphrases, payload
swaps within the same attack type (`augment_pairs.py`, ~6×). Validation is
**not** augmented.

Summary JSON: [`dataset_summary.json`](dataset_summary.json)  
Cleaning log: [`cleaning_report.txt`](cleaning_report.txt)

---

## 2. CodeT5+ metrics (primary model eval)

Copied from the training repo `results/`:

| Variant | Valid format % | Attack % | Injection % | Exact match % |
|---------|----------------|----------|-------------|---------------|
| Before (`Salesforce/codet5p-220m`) | 0.0 | 0.0 | 0.0 | 0.0 |
| After (`models/codet5p-apisentinel`) | **100.0** | **31.3** | **60.2** | **12.0** |

Files: [`model/before_after_metrics.csv`](model/before_after_metrics.csv),
[`model/comparison_metrics.csv`](model/comparison_metrics.csv),
[`model/before_after_examples.json`](model/before_after_examples.json)

Reproduce in the training repo:

```bash
cd ~/Projects/fydp_training_dataset
python scripts/evaluate_before_after.py
```

Task the model is scored on: generate  
`attack: … | location: … | payload: …` from method + path + risk.

---

## 3. Classifier before/after — **primary CM on 832 only**

Fair compare: legacy snapshot [`legacy_classifier_snapshot.py`](legacy_classifier_snapshot.py)
(git `e91e068`) vs current `app/services/classifier.py` on
[`dataset_clean.csv`](dataset_clean.csv) (**same 832 as train repo**).

**Primary metrics file:** [`classifier_before_after.json`](classifier_before_after.json) (`n=832`).

| | Before | After | Δ |
|--|--------|-------|---|
| F1 | 0.7508 | **0.7747** | **+0.0239** |
| Recall | 0.7126 | **0.7515** | **+0.0389** |
| Precision | 0.7933 | 0.7994 | +0.0061 |
| FN | 96 | **83** | **−13** |
| TP | 238 | **251** | **+13** |

```bash
cd backend
.venv/bin/python scripts/eval_classifier_before_after.py   # → n must be 832
.venv/bin/python scripts/smoke_classifier.py               # smoke only
```

Also writes [`classifier_before_after_rows.csv`](classifier_before_after_rows.csv).

---

## 4. HTML report for slides / PDF

Open [`fyp-metrics-report.html`](fyp-metrics-report.html) → Print → Save as PDF.
Covers dataset + CodeT5+ + classifier confusion matrices.
