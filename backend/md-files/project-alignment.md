# API Sentinel — alignment & context (for humans + Cursor)

**Purpose:** Preserve decisions, open questions, and scope so chats stay grounded without re-explaining the full FYP. Reference this file in Cursor with `@md-files/project-alignment.md` (or `@md-files/project-idea.md` for the original spec).

**Companion:** `md-files/project-idea.md` — pipeline, tech stack, team roles, dataset columns.

**Scope for assistants:** Treat this as a **university FYP with a demo deadline**. Prefer the **simplest** design that works for the demo. Do not push enterprise topics (rate limiting, multi-tenancy, hard authorization product rules, scalability) unless Abdul explicitly asks.

---

## Novelty (what we defend)

The project’s core story is an **end-to-end pipeline**: user uploads **Swagger/OpenAPI** → system parses endpoints → risk scoring → **generated security tests** (model + rules) → isolated execution → rule-based classification → structured report. Novelty is the **integrated product**, not “ML replaces all logic.”

---

## Current focus (who owns what)

| Area | Owner | Notes |
|------|--------|--------|
| Parser (OpenAPI → normalized endpoints) | Abdul | Priority: reliable extraction for the rest of the pipeline |
| Dataset collection + labeling workflow | Haris / Eqan | CSV columns documented below |
| Model training (CodeT5+ / QLoRA, etc.) | Haris (+ team) | Backend consumes model or a stub until ready |
| Docker executor | Abdul | Decide execution details when scan work starts |
| Classifier (rule-based) | TBD / team | Stub until scan path exists |
| Frontend | Abdul / Eqan | Lock API shapes early |

---

## Preserving “context window” — what actually helps

1. **This markdown file (and `project-idea.md`)** — Version-controlled, shareable, `@`-mentionable in Cursor. **Best default** for project memory.
2. **Short Cursor rule (optional)** — e.g. `.cursor/rules/api-sentinel.mdc` with 10–20 lines: “Parser must output X; never store raw Swagger; …” so every session inherits it without pasting chat history.
3. **MCP servers** — Useful for **live tools** (query Supabase, call your running API, fetch docs). They are **not** a substitute for a written spec; use them when you need automation, not to “store” the FYP story.

---

## Decisions already locked (do not reopen without team)

- Store **only parsed endpoints** in Supabase, **not** the raw Swagger file.
- **Risk engine** and **classifier** are **rule-based only** (no ML there).
- Dataset balance target: **~60% vulnerable, ~40% false positive** (min **~30%** false positive).
- Training stack: **QLoRA** on free Colab T4 where possible.

---

## Discussion pace (avoid overwhelm)

We handle the project explanation **one topic at a time** in chat. This file only highlights **one active topic**; the rest stays in a **short backlog** until you pick the next.

**Active topic (update when you start a new thread):** *(aligned 2026-04-12 — parser v1 contract + upload rules + DB direction; implementation next)*

**Backlog (one line each — expand only when that topic is active):**

1. ~~Parser v1 scope~~ — **locked** (Swagger / OpenAPI **2.0** only; see contract below).
2. Dataset: label definitions (`is_vulnerability`, `severity`, `reason`) so Haris + Eqan stay aligned.
3. Scan target (who supplies base URL) when scan route is built.
4. Docker run details when execution milestone starts (Abdul owns executor).
5. API JSON shapes for upload / scan / report (freeze when frontend wires in).
6. ~~Evaluation story for thesis / viva~~ — **locked (corrected 2026-10-29)**:
   - **Primary:** CodeT5+ test-case generation metrics on the multi-app dataset
     (832 clean rows → 4,494 augmented train pairs; apps: JuiceShop, VAmPI, Crapi, Vapi, DVR).
     Before/after on val: format 0→100%, attack 0→31.3%, injection 0→60.2%. See [`backend/eval/README.md`](../eval/README.md) and `fyp-metrics-report.html`.
   - **Secondary / smoke only:** rule-based classifier F1 on `classifier_smoke_seed.csv` (60 rows) — **not** the FYP dataset size.

When you open a Cursor chat, say something like: “Topic 1 only” or “Parser scope only” — we ignore the rest until you say otherwise.

---

## Dataset CSV shape (team — current plan)

**Haris (collection / row generation):**

`ID` | `API_Source` | `Endpoint` | `Method` | `Attack_Type` | `Payload` | `status_code` | `response_body` | `Mode`

- **`Mode`:** e.g. secure VAmPI vs vulnerable VAmPI (and other sources like Juice Shop when you add them — see `project-idea.md`).

**Eqan (labels, same row):**

`is_vulnerability` | `severity` | `reason`

*(Optional later: document allowed values for `severity` and examples of `reason` when topic 2 is active.)*

---

## Parser v1 contract (**locked**)

**Input:** Swagger **2.0** JSON document (`swagger: "2.0"`). **No** OpenAPI 3.0 in v1.

**Output:** A `list` of Python `dict`s, **one per operation** (method + path). Each dict:

| Field | Type | Meaning |
|--------|------|--------|
| `method` | `str` | `GET` / `POST` / `PUT` / `PATCH` / `DELETE` |
| `path` | `str` | Raw path e.g. `/users/login` |
| `path_params` | `list` | Path variable names e.g. `["username"]` |
| `query_params` | `list` | Query parameter names e.g. `["search", "page"]` |
| `has_body` | `bool` | `True` if this operation accepts a **JSON** request body |
| `auth_required` | `bool` | `True` if a **security requirement** applies to this operation in the spec |
| `base_url` | `str` | From **`host` + `basePath`** (2.0), e.g. `http://localhost:5000/api/v1` |

**Rules:**

- **No `$ref` resolution** in v1. **Skip** any parameter object that is only a `$ref` (ignore that param for `path_params` / `query_params` / body detection).
- **Multiple servers:** not applicable for 2.0; single `host` + `basePath` → `base_url`. (If `schemes` exists, pick **`https`** if listed else **`http`** for the URL prefix — document in code comment when implemented.)

**Consumers:** **Risk engine** uses `method`, `path`, `auth_required`. **Docker runner** (later) uses `base_url`, `path`, `method`, `path_params`, `query_params`, `has_body`.

---

## Upload & errors (**locked** for v1)

- **Format:** JSON only (no YAML in v1).
- **Max file size:** undecided — pick a single cap when implementing (e.g. **1 MB** for demo) and enforce in Flask.
- **Invalid / unparsable spec:** generic message for the user, e.g. that something went wrong and to **contact support** (no stack traces or spec-validator jargon in the API response).

---

## Database direction (FYP — keep it simple)

**MongoDB:** **Not required** for this project. Postgres **`jsonb`** already stores a **list of endpoint dicts** of similar shape; that is exactly what you need.

- **Current migrations:** `uploads` has `endpoints jsonb`; `reports` references `upload_id`. One row per upload is enough for a demo.
- **“Don’t store hundreds” / show one-by-one:** That is mostly **UX + API**, not a database family choice. Simple options: (1) return `endpoints` from the upload response and let the **frontend** paginate one card at a time; or (2) add **`GET /api/upload/<id>/endpoints?page=&page_size=`** that slices the stored array — still Postgres, no Mongo.
- **Optional demo cap:** e.g. parse all but only persist or only expose the **first N** operations (e.g. 50) if you want a bounded demo — team choice.

**Policy:** Raw Swagger is **not** stored. Applied via `003_drop_uploads_raw_column.sql` + upload route (no `raw` in insert).

---

## Changelog

| Date | Note |
|------|------|
| 2026-04-12 | Created alignment doc; novelty = full pipeline; Abdul on parser; context = MD + optional Cursor rules, not MCP for memory |
| 2026-04-12 | Replaced long open-questions block with one-topic-at-a-time + backlog; added dataset column split (Haris vs Eqan) |
| 2026-04-12 | Locked parser v1 (Swagger 2.0, fields, rules); upload JSON + generic error; FYP scope note; DB = Postgres/jsonb, skip Mongo; Docker executor = Abdul; noted `raw` vs policy mismatch |
| 2026-04-12 | Removed `raw` from uploads: migration `003` + upload insert |
| 2026-10-23 | Locked classifier eval metrics: binary F1 primary + severity accuracy secondary; seed in `eval/vampi_labels.csv` |
| 2026-10-29 | Corrected eval story: primary = CodeT5+ on 832/4494 multi-app dataset; demoted 60-row CSV to classifier smoke; synced Oct-27 model weights into `backend/models/` |
