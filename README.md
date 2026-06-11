# API Sentinel

Monorepo for the API Sentinel security scanning product.

## Structure

```
api_sentinel/
├── backend/    Flask API (port 5000)
├── frontend/   Next.js app (port 3000)
└── .cursor/    Cursor agent rules
```

## Quick start

```bash
./scripts/setup.sh        # first time (add --ml for ML deps)
./scripts/run.sh            # starts backend + frontend
```

## Prerequisites

- Python 3.12+
- Node.js 20+
- Supabase project (auth + storage)

## Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
# Optional ML test-case generation:
# pip install -r requirements-ml.txt

cp .env.example .env   # fill in Supabase + secret key
python run.py          # http://localhost:5000
```

## Frontend

```bash
cd frontend
npm install
cp .env.example .env.local   # fill in Supabase + backend URL
npm run dev                  # http://localhost:3000
```

### Frontend env vars

| Variable | Example |
|----------|---------|
| `NEXT_PUBLIC_BACKEND_URL` | `http://localhost:5000` |
| `NEXT_PUBLIC_SUPABASE_URL` | your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | your Supabase anon key |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` |

## Development

Run backend and frontend in separate terminals. The frontend calls the backend at `NEXT_PUBLIC_BACKEND_URL`.
