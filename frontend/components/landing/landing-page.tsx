"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

const STEPS = [
  {
    id: "upload",
    label: "Upload",
    title: "Upload an OpenAPI spec",
    body: "A developer drops in Swagger or OpenAPI. The parser pulls method, path, parameters, and whether the route requires auth. The raw file is not stored.",
    preview: [
      { k: "POST", v: "/users/v1/login" },
      { k: "GET", v: "/users/v1/{username}" },
      { k: "PUT", v: "/users/v1/{username}/email" },
    ],
    note: "3 operations extracted",
  },
  {
    id: "risk",
    label: "Risk",
    title: "Score each endpoint",
    body: "A rule-based risk engine marks routes HIGH, MEDIUM, or LOW from the method and path. Login, admin, and delete routes get more tests.",
    preview: [
      { k: "HIGH", v: "POST /users/v1/login" },
      { k: "HIGH", v: "DELETE /users/v1/{username}" },
      { k: "LOW", v: "GET /books/v1" },
    ],
    note: "More tests on higher risk",
  },
  {
    id: "generate",
    label: "Generate",
    title: "CodeT5+ writes the tests",
    body: "A fine-tuned CodeT5+ model turns method, path, and risk into structured cases: attack type, injection point, and payload.",
    preview: [
      { k: "SQL_INJECTION", v: "body · ' OR 1=1--" },
      { k: "BROKEN_AUTH", v: "header · no token" },
      { k: "BOLA", v: "path · another user id" },
    ],
    note: "attack | location | payload",
  },
  {
    id: "classify",
    label: "Classify",
    title: "Label what came back",
    body: "Each response is classified with rules: vulnerability or not, severity, a short reason, and a confidence score. Critical findings are the ones with private data or a confirmed injection leak.",
    preview: [
      { k: "CRITICAL", v: "BOLA · email of another user" },
      { k: "HIGH", v: "SQLi · database error leaked" },
      { k: "INFO", v: "401 · auth required" },
    ],
    note: "Rule-based, not a second model",
  },
  {
    id: "report",
    label: "Report",
    title: "Share the report",
    body: "The dashboard stores history, compares scans, and can open a read-only share link. Slack can include the tester’s name and that public link.",
    preview: [
      { k: "Findings", v: "12 labeled" },
      { k: "Highest", v: "CRITICAL" },
      { k: "Share", v: "/share/…" },
    ],
    note: "Ready for a supervisor or teammate",
  },
] as const;

const TEAM = [
  {
    name: "Abdul Wahab",
    id: "IU02-0123-0982",
    role: "Backend and frontend",
    bio: "Pitched API Sentinel. Owns the Flask API and the Next.js app the team demos.",
    photo: "/team/abdul-wahab.png",
  },
  {
    name: "Muhammad Haris",
    id: "IU02-0322-0471",
    role: "Dataset and CodeT5+",
    bio: "Built the multi-app dataset and fine-tuned CodeT5+ so the scanner can write its own test cases.",
    photo: "/team/muhammad-haris.jpg",
  },
  {
    name: "Eqan Hanif",
    id: "IU02-0322-0253",
    role: "Frontend and labeling",
    bio: "Works on the product UI and the labeled rows the classifier and model are scored against.",
    photo: "/team/eqan-hanif.png",
  },
  {
    name: "Saif Ahmed",
    id: "IU02-0222-0453",
    role: "UI and documentation",
    bio: "Owns the Figma direction and the written FYP material around the product.",
    photo: "/team/saif-ahmed.png",
  },
] as const;

export function LandingPage({ signedIn }: { signedIn: boolean }) {
  const [step, setStep] = useState(0);
  const active = STEPS[step];
  const primaryHref = signedIn ? "/dashboard" : "/login";
  const primaryLabel = signedIn ? "Open dashboard" : "Sign in";

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-[#111]">
      <header className="sticky top-0 z-20 border-b border-black/5 bg-white/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-3">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/api-sentinel-logo-1.png" alt="" width={28} height={28} priority />
            <span className="text-sm font-semibold">API Sentinel</span>
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-[#5c6370] md:flex">
            <a href="#how" className="hover:text-[#111]">How it works</a>
            <Link href="/for-everyone" className="hover:text-[#111]">
              For everyone
            </Link>
            <a href="#model" className="hover:text-[#111]">Model</a>
            <a href="#team" className="hover:text-[#111]">Team</a>
            <a href="#fyp" className="hover:text-[#111]">FYP-I</a>
          </nav>
          <div className="flex items-center gap-2">
            {!signedIn && (
              <Link href="/signup" className="hidden rounded-full px-3 py-2 text-sm font-medium sm:inline">
                Create account
              </Link>
            )}
            <Link
              href={primaryHref}
              className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              {primaryLabel}
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-[1.1fr_0.9fr] md:py-20">
          <div>
            <p className="text-sm font-medium text-primary">Iqra University · BS Computer Science · FYP</p>
            <h1 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight text-balance text-[#111] md:text-5xl">
              Security tests for a REST API, from the spec alone.
            </h1>
            <p className="mt-4 max-w-lg text-base leading-7 text-[#5c6370]">
              Upload Swagger or OpenAPI. API Sentinel scores the routes, generates
              attack cases with a fine-tuned CodeT5+ model, runs them, and writes
              a severity report.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={primaryHref}
                className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
              >
                {primaryLabel}
              </Link>
              <Link
                href="/for-everyone"
                className="rounded-full border border-[#d7d7de] bg-white px-5 py-2.5 text-sm font-medium text-[#111]"
              >
                For non-technical users
              </Link>
            </div>
          </div>

          <div className="rounded-3xl bg-primary p-5 text-primary-foreground shadow-sm">
            <p className="text-xs font-medium tracking-wide text-white/70 uppercase">One scan</p>
            <div className="mt-4 space-y-2 font-mono text-sm">
              <p className="rounded-xl bg-white/10 px-3 py-2">1 · parse swagger.json</p>
              <p className="rounded-xl bg-white/10 px-3 py-2">2 · risk: login → HIGH</p>
              <p className="rounded-xl bg-white/10 px-3 py-2">3 · CodeT5+ → SQLi, BOLA, auth</p>
              <p className="rounded-xl bg-white px-3 py-2 text-foreground">4 · CRITICAL · other user email</p>
            </div>
          </div>
        </section>

        <section id="how" className="border-y border-black/5 bg-white">
          <div className="mx-auto w-full max-w-6xl px-5 py-16">
            <h2 className="text-2xl font-semibold tracking-tight">What it does</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#5c6370]">
              Pick a stage. The panel on the right is the same kind of output the product produces.
            </p>

            <div className="mt-8 grid gap-6 lg:grid-cols-[220px_1fr]">
              <div className="flex gap-2 overflow-x-auto lg:flex-col">
                {STEPS.map((item, index) => {
                  const on = index === step;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setStep(index)}
                      className={`shrink-0 rounded-2xl px-4 py-3 text-left text-sm transition-colors ${
                        on ? "bg-primary text-primary-foreground" : "bg-[#f6f7fb] hover:bg-secondary"
                      }`}
                    >
                      <span className="block text-xs opacity-70">0{index + 1}</span>
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-3xl border border-border bg-[#f6f7fb] p-6 md:p-8">
                <h3 className="text-xl font-semibold">{active.title}</h3>
                <p className="mt-2 max-w-xl text-sm leading-6 text-[#5c6370]">{active.body}</p>
                <ul className="mt-6 space-y-2">
                  {active.preview.map((row) => (
                    <li
                      key={row.v}
                      className="flex items-center justify-between gap-4 rounded-xl bg-white px-4 py-3 text-sm"
                    >
                      <span className="font-medium text-primary">{row.k}</span>
                      <span className="truncate text-[#5c6370]">{row.v}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs text-[#5c6370]">{active.note}</p>
              </div>
            </div>
          </div>
        </section>

        <section id="model" className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Why CodeT5+ is the generator</h2>
            <p className="mt-3 text-sm leading-6 text-[#5c6370]">
              We compared code models on the same validation set. CodeT5+ is the one
              that reliably emits the test format the scanner can run, and it places
              payloads in the right spot more often than the smaller baselines.
            </p>
            <ul className="mt-5 space-y-2 text-sm">
              <li className="rounded-xl bg-white px-4 py-3">Valid test format: 100%</li>
              <li className="rounded-xl bg-white px-4 py-3">Injection point correct: about 60%</li>
              <li className="rounded-xl bg-white px-4 py-3">Trained on 5 vulnerable APIs, then augmented</li>
            </ul>
          </div>
          <figure className="overflow-hidden rounded-3xl border border-border bg-white">
            <Image
              src="/landing/model-comparison.jpg"
              alt="Bar chart comparing CodeT5+, CodeT5, UniXcoder, and DistilGPT-2 on valid format, attack type, injection point, and exact match"
              width={1650}
              height={825}
              className="h-auto w-full"
            />
            <figcaption className="px-4 py-3 text-xs text-[#5c6370]">
              Model comparison from the FYP-I report. CodeT5+ is the selected generator.
            </figcaption>
          </figure>
        </section>

        <section id="team" className="border-y border-black/5 bg-white">
          <div className="mx-auto w-full max-w-6xl px-5 py-16">
            <h2 className="text-2xl font-semibold tracking-tight">The team</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#5c6370]">
              Bachelor of Science in Computer Science, Iqra University. Supervisor: Ms. Hira Farman, Senior Lecturer.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {TEAM.map((member) => (
                <article
                  key={member.id}
                  className="group overflow-hidden rounded-3xl border border-border bg-[#f6f7fb]"
                >
                  <div className="flex h-64 items-end justify-center bg-white">
                    <Image
                      src={member.photo}
                      alt={member.name}
                      width={270}
                      height={280}
                      className="h-60 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-4">
                    <h3 className="font-semibold">{member.name}</h3>
                    <p className="text-xs text-[#5c6370]">{member.id}</p>
                    <p className="mt-2 text-sm font-medium text-primary">{member.role}</p>
                    <p className="mt-1 text-sm leading-5 text-[#5c6370]">{member.bio}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="fyp" className="mx-auto w-full max-w-6xl px-5 py-16">
          <div className="grid items-start gap-8 lg:grid-cols-[1fr_504px]">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">FYP-I cleared</h2>
              <p className="mt-3 max-w-lg text-sm leading-6 text-[#5c6370]">
                The first evaluation passed. The post below is the team announcement
                from LinkedIn. Sign in on this site to open the working scanner.
              </p>
              <Link
                href={primaryHref}
                className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
              >
                {primaryLabel}
              </Link>
            </div>
            <div className="overflow-hidden rounded-3xl border border-border bg-white">
              <iframe
                src="https://www.linkedin.com/embed/feed/update/urn:li:share:7482803565338451968?collapsed=1"
                height={611}
                width={504}
                className="h-[611px] w-full max-w-[504px]"
                title="LinkedIn post: API Sentinel FYP-I cleared"
                allowFullScreen
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-black/5 bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs text-[#5c6370]">
          <p>API Sentinel · Iqra University</p>
          <a
            href="https://www.linkedin.com/feed/update/urn:li:share:7482803565338451968"
            className="underline-offset-2 hover:underline"
            target="_blank"
            rel="noreferrer"
          >
            Open the LinkedIn post
          </a>
        </div>
      </footer>
    </div>
  );
}
