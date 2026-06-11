export type HelpStep = {
  step: number;
  title: string;
  description: string;
};

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

export type GlossaryItem = {
  term: string;
  definition: string;
};

export const GETTING_STARTED_STEPS: HelpStep[] = [
  {
    step: 1,
    title: "Upload your API spec",
    description:
      "Upload a Swagger/OpenAPI JSON file or paste raw JSON (Postman collections are supported). API Sentinel parses endpoints automatically.",
  },
  {
    step: 2,
    title: "Select endpoints",
    description:
      "Pick 1 to 5 endpoints to scan. Endpoints that require authentication are flagged so you can provide a Bearer token later.",
  },
  {
    step: 3,
    title: "Set the target API",
    description:
      "Point scans at the API you want to test — not API Sentinel itself. For local apps, use localhost with the correct port (e.g. VAmPI on :5001).",
  },
  {
    step: 4,
    title: "Run the scan",
    description:
      "Optionally enable rate-limit checking and set burst size. Add a Bearer token if any selected route requires auth, then start the scan.",
  },
  {
    step: 5,
    title: "Review the report",
    description:
      "Results are grouped by endpoint with attack types, outcomes, and rate-limit verdicts. Reports are also saved under History.",
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "target-url",
    question: "What target URL should I use?",
    answer:
      "Use the base URL of the API you are security-testing. API Sentinel runs on port 5000 by default — do not scan that unless you mean to test Sentinel itself. For VAmPI locally, use http://localhost:5001.",
  },
  {
    id: "bearer-token",
    question: "Why does the scan need a Bearer token?",
    answer:
      "If you select endpoints marked as auth-required, the scanner sends requests with your token so tests run as an authenticated user. Without it, those routes may return 401 and some checks (including rate limiting) become inconclusive.",
  },
  {
    id: "rate-limit-inconclusive",
    question: 'What does "Inconclusive rate limit check" mean?',
    answer:
      "The burst test ran, but responses were neither success (2xx) nor throttle (429). Common causes: 401/403 without auth, 404 wrong path, or 400 validation errors. Open burst details to see status codes like 401 × 25.",
  },
  {
    id: "where-reports",
    question: "Where are my reports saved?",
    answer:
      "After a scan, step 5 shows the report immediately. All runs are listed under Dashboard → History. Open any row to see the full structured report.",
  },
  {
    id: "rate-limit-off",
    question: "When is rate limiting reported as missing?",
    answer:
      "If many rapid identical requests all return 2xx with no 429 responses or rate-limit headers, the API is classified as not throttling traffic — a potential abuse risk on sensitive routes like login.",
  },
];

export const GLOSSARY_ITEMS: GlossaryItem[] = [
  {
    term: "SQL Injection",
    definition:
      "Sends crafted SQL fragments in inputs to see if the database leaks errors or accepts malicious queries.",
  },
  {
    term: "NoSQL Injection",
    definition:
      "Uses operators like $ne in JSON bodies to probe document databases for logic bypass or error leakage.",
  },
  {
    term: "Broken Auth",
    definition:
      "Calls protected routes without a valid token to check if authentication is actually enforced.",
  },
  {
    term: "XSS",
    definition:
      "Injects script-like payloads to detect if user input is reflected unencoded in responses.",
  },
  {
    term: "BOLA / IDOR",
    definition:
      "Attempts to access another user's resource by changing IDs in the path or parameters.",
  },
  {
    term: "Mass Assignment",
    definition:
      "Sends privileged fields (e.g. role: admin) to see if the API accepts fields that should be server-controlled.",
  },
  {
    term: "Rate Limiting",
    definition:
      "Sends a burst of rapid requests to detect whether the API throttles abuse (429, Retry-After, X-RateLimit headers).",
  },
  {
    term: "SSTI",
    definition:
      "Template injection probes (e.g. {{7*7}}) to detect server-side template evaluation in responses.",
  },
];

export const TROUBLESHOOTING_ITEMS: string[] = [
  "Backend unhealthy — ensure Flask is running (./scripts/run.sh or python run.py in backend/) and NEXT_PUBLIC_BACKEND_URL points to http://localhost:5000.",
  "401 on History or scan APIs — sign out and back in; confirm frontend/.env.local uses your real Supabase URL and anon key (not placeholders).",
  "Upload returns 500 — check backend terminal logs; verify SUPABASE_KEY is the secret key and migrations are applied (supabase db push).",
  "Scan hits wrong API — confirm target port in step 3 or set defaults in Settings.",
  "ML test cases empty — optional; install requirements-ml.txt and place the CodeT5+ model under backend/models/. Scans still run with rule-based cases.",
];

export const QUICK_LINKS = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Upload API", href: "/dashboard/upload-api" },
  { label: "History", href: "/dashboard/history" },
  { label: "Settings", href: "/dashboard/settings" },
];

export const EXTERNAL_LINKS = [
  {
    label: "Project README",
    href: "https://github.com/abdulwahb1/api_sentinel_mono_repo",
    description: "Setup, env vars, and monorepo structure",
  },
];
