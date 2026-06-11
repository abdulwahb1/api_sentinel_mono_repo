You are assisting with a Final Year Project called API Sentinel — an AI-powered REST API Security Testing Platform built by a 4-person university team at Iqra University, Karachi.

## Project Summary

A developer uploads a Swagger/OpenAPI JSON file. The system automatically parses endpoints, scores their risk, generates targeted security test cases using a fine-tuned AI model, executes them inside isolated Docker containers, classifies results using a rule-based engine, and produces a structured vulnerability report. Zero manual effort required.

## Full Pipeline

1. Swagger Parser → extracts method, path, params, auth_required per endpoint
2. Risk Engine (rule-based) → scores each endpoint HIGH / MEDIUM / LOW
3. CodeT5+ (fine-tuned) → generates targeted test cases based on risk score
4. Docker Executor → each test runs in its own isolated container, returns status_code + response_body
5. Classifier (rule-based) → determines is_vulnerability, severity, reason
6. Report Generator → structured output with findings, severity, remediation

## Tech Stack

- Backend: Flask (Python), Supabase (PostgreSQL via supabase-py), Docker SDK
- Frontend: Next.js (React)
- AI: CodeT5+ fine-tuned with QLoRA on Google Colab (T4 GPU)
- Infrastructure: Docker, Docker Compose
- CI/CD: GitHub Actions

## Backend Structure

app/
**init**.py # Flask app factory
db.py # Supabase client init
config.py # loads .env variables
routes/
upload.py # POST /api/upload — accepts Swagger JSON, parses immediately, stores only extracted endpoints (NOT raw file)
scan.py # POST /api/scan — triggers full pipeline
report.py # GET /api/report/<id> — returns scan report
services/
swagger_parser.py # parses Swagger file, extracts endpoints
risk_engine.py # scores endpoints HIGH/MED/LOW using if/else rules
docker_runner.py # STUB — Haris will implement Docker container execution
classifier.py # STUB — rule-based classifier, Haris will implement
run.py # entry point
.env # SUPABASE_URL, SUPABASE_KEY

## Dataset

CSV columns (Haris fills): ID | API_Source | Endpoint | Method | Attack_Type | Payload | status_code | response_body | Mode
CSV columns (Eqan labels): is_vulnerability | severity | reason

Sources: VAmPI (vulnerable + secure mode) and OWASP Juice Shop (vulnerable only)
Target: ~300 base rows expanded to 900+ via augmentation (attribute shuffling, synonym mapping, path permutation)

## Attack Types Per Endpoint

- POST /login or /register → SQLi, NoSQLi, XSS, Broken Auth, SSTI (5 attacks)
- GET /resource/{id} → BOLA/IDOR, Broken Auth, SQLi on param (3 attacks)
- GET /resources → Broken Auth, SQLi on query params, BOLA (3 attacks)
- POST /resources → SQLi, XSS, Mass Assignment, Broken Auth (4 attacks)
- PUT/PATCH /{id} → BOLA, Broken Auth, Mass Assignment, SQLi (4 attacks)
- DELETE /{id} → BOLA, Broken Auth, Invalid ID (3 attacks)
- POST /upload → LFI, Command Injection, XSS via filename (3 attacks)

## Risk Engine Rules

- DELETE or path contains login/auth/admin/password/token → HIGH (6 tests)
- PUT/PATCH or POST → MEDIUM (4 tests)
- GET → LOW (2 tests)

## Classifier Severity Levels

- CRITICAL: auth bypass returning data, BOLA exposing private data, privilege escalation
- HIGH: SQLi confirmed via database error in body, NoSQLi returning wrong data, command injection output visible
- MEDIUM: XSS payload reflected unescaped, SSTI confirmed via template execution
- NONE: is_vulnerability = FALSE (400, 401, 403 responses, input sanitized)

## AI Model

Primary: CodeT5+ (Salesforce/codet5-small) with QLoRA
Fallback order: CodeT5 original → UniXcoder → StarCoder 1B (QLoRA) → GPT-2 → DistilGPT-2

## Team

- Abdul Wahab (me) — 2 years Next.js experience, pitched the idea, owns Flask backend structure + Next.js frontend, works 30-33hrs/week so limited FYP time
- Haris — Python/Node.js, owns dataset collection script + CodeT5+ fine-tuning + Docker SDK implementation
- Eqan — React.js, owns frontend components + dataset labeling
- Saif — no tech background, owns UI/UX design in Figma + documentation

## Current Progress

- Flask backend scaffolded with upload route working
- Upload route parses Swagger immediately and stores only extracted endpoints in Supabase (raw file intentionally excluded)
- Supabase connected via supabase-py (no SQLAlchemy)
- Dataset CSV structure defined, awaiting Haris to run attacks against live VAmPI + Juice Shop

## Important Decisions Already Made

- Store only parsed endpoints in Supabase, never the raw Swagger file
- Classifier is rule-based only, no ML
- Risk engine is rule-based only, no ML
- QLoRA for fine-tuning to run on free Google Colab T4
- VAmPI has vulnerable + secure mode (use both for balanced dataset)
- Juice Shop has no secure mode (use vulnerable only, supplement with VAmPI secure rows for false positives)
- Dataset split target: ~60% vulnerable, ~40% false positive (minimum 30% false positive)

Now you have full context about the project. Ask me what you need or I will tell you what I need help with.
