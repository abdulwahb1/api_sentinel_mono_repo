"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

const BEFORE = [
  "Someone had to write attack tests by hand",
  "Security tools were built for specialists",
  "Results were hard for a manager or founder to read",
  "A small team often skipped API security until late",
];

const AFTER = [
  "You upload one API file and press scan",
  "The system writes and runs the tests for you",
  "The report uses plain severity labels",
  "You can share a link with a teammate or supervisor",
];

const GUIDE = [
  {
    id: "account",
    title: "Create an account",
    plain: "Sign up with your email. No security certificate or special software install is required in the browser.",
    screen: {
      title: "Welcome",
      lines: [
        { label: "Email", value: "you@company.com" },
        { label: "Password", value: "••••••••" },
        { label: "Action", value: "Create account" },
      ],
      tip: "Same idea as signing into any web app.",
    },
  },
  {
    id: "upload",
    title: "Upload the API description file",
    plain:
      "Ask a developer for the Swagger or OpenAPI file — one JSON file that describes the API. You do not need to write code. Drag it into Upload API.",
    screen: {
      title: "Upload API",
      lines: [
        { label: "File", value: "vampi-openapi.json" },
        { label: "Status", value: "Endpoints found: 12" },
        { label: "Next", value: "Ready to scan" },
      ],
      tip: "Think of this file as a map of the API, not as source code.",
    },
  },
  {
    id: "scan",
    title: "Start a scan",
    plain:
      "Enter where the API is running (for a demo, that might be a test server). Press scan. API Sentinel generates tests, runs them, and labels the results.",
    screen: {
      title: "Scan in progress",
      lines: [
        { label: "Step 1", value: "Reading endpoints" },
        { label: "Step 2", value: "Writing security tests" },
        { label: "Step 3", value: "Checking responses" },
      ],
      tip: "You wait. The hard part runs in the background.",
    },
  },
  {
    id: "report",
    title: "Read the report",
    plain:
      "Open History to see findings. CRITICAL and HIGH need attention. Each item has a short reason in everyday language, not only technical jargon.",
    screen: {
      title: "Scan report",
      lines: [
        { label: "CRITICAL", value: "Another user’s private data was visible" },
        { label: "HIGH", value: "Database error leaked after a bad input" },
        { label: "INFO", value: "Login correctly blocked a guest" },
      ],
      tip: "Share the report link if someone else only needs to read it.",
    },
  },
] as const;

const WHO = [
  {
    title: "Product managers",
    body: "See whether a release still has open API risks without sitting through a specialist tool.",
  },
  {
    title: "Founders and small teams",
    body: "Run a first security pass when you do not have a dedicated security engineer yet.",
  },
  {
    title: "Students and supervisors",
    body: "Demo the full path from file upload to report without teaching a fuzzing toolkit first.",
  },
  {
    title: "Developers handing off",
    body: "Give a non-technical stakeholder a shareable report instead of a console dump.",
  },
] as const;

export function ForEveryonePage({ signedIn }: { signedIn: boolean }) {
  const [step, setStep] = useState(0);
  const active = GUIDE[step];
  const primaryHref = signedIn ? "/dashboard" : "/login";
  const primaryLabel = signedIn ? "Open dashboard" : "Sign in to try it";

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-[#111]">
      <header className="sticky top-0 z-20 border-b border-black/5 bg-white/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-3">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/api-sentinel-logo-1.png" alt="" width={28} height={28} priority />
            <span className="text-sm font-semibold">API Sentinel</span>
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-[#5c6370] md:flex">
            <Link href="/" className="hover:text-[#111]">
              Home
            </Link>
            <Link href="/#team" className="hover:text-[#111]">
              Team
            </Link>
            <span className="font-medium text-[#111]">For everyone</span>
          </nav>
          <Link
            href={primaryHref}
            className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            {primaryLabel}
          </Link>
        </div>
      </header>

      <main>
        <section className="mx-auto w-full max-w-6xl px-5 py-14 md:py-20">
          <p className="text-sm font-medium text-primary">FYP-I highlight</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-balance md:text-5xl">
            Built so you do not need to be a security engineer to run a first API check.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[#5c6370]">
            Traditional API security testing is hard for non-technical people: tools
            assume you can write attacks, read HTTP traffic, and interpret raw output.
            API Sentinel turns that into a short flow — upload a file, start a scan,
            read a report.
          </p>
        </section>

        <section className="border-y border-black/5 bg-white">
          <div className="mx-auto grid w-full max-w-6xl gap-6 px-5 py-14 md:grid-cols-2">
            <div className="rounded-3xl border border-border bg-[#f6f7fb] p-6">
              <h2 className="text-lg font-semibold">Before</h2>
              <p className="mt-1 text-sm text-[#5c6370]">What non-tech users usually face</p>
              <ul className="mt-5 space-y-3">
                {BEFORE.map((item) => (
                  <li key={item} className="rounded-2xl bg-white px-4 py-3 text-sm leading-6">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-3xl bg-primary p-6 text-primary-foreground">
              <h2 className="text-lg font-semibold">With API Sentinel</h2>
              <p className="mt-1 text-sm text-white/75">What this product changes</p>
              <ul className="mt-5 space-y-3">
                {AFTER.map((item) => (
                  <li key={item} className="rounded-2xl bg-white/10 px-4 py-3 text-sm leading-6">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 py-16">
          <h2 className="text-2xl font-semibold tracking-tight">Try the walkthrough</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#5c6370]">
            Tap each step. The panel on the right shows what you would see in the product,
            explained without tool jargon.
          </p>

          <div className="mt-8 grid gap-6 lg:grid-cols-[240px_1fr]">
            <div className="flex gap-2 overflow-x-auto lg:flex-col">
              {GUIDE.map((item, index) => {
                const on = index === step;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStep(index)}
                    className={`shrink-0 rounded-2xl px-4 py-3 text-left text-sm transition-colors ${
                      on ? "bg-primary text-primary-foreground" : "bg-white hover:bg-secondary"
                    }`}
                  >
                    <span className="block text-xs opacity-70">Step {index + 1}</span>
                    {item.title}
                  </button>
                );
              })}
            </div>

            <div className="grid gap-4 rounded-3xl border border-border bg-white p-6 md:grid-cols-2 md:p-8">
              <div>
                <h3 className="text-xl font-semibold">{active.title}</h3>
                <p className="mt-3 text-sm leading-6 text-[#5c6370]">{active.plain}</p>
                <div className="mt-6 flex gap-2">
                  <button
                    type="button"
                    disabled={step === 0}
                    onClick={() => setStep((s) => Math.max(0, s - 1))}
                    className="rounded-full border border-[#d7d7de] px-4 py-2 text-sm disabled:opacity-40"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={step === GUIDE.length - 1}
                    onClick={() => setStep((s) => Math.min(GUIDE.length - 1, s + 1))}
                    className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>

              <div className="rounded-3xl bg-[#111] p-5 text-white">
                <p className="text-xs font-medium tracking-wide text-white/55 uppercase">
                  Product preview
                </p>
                <p className="mt-2 text-lg font-semibold">{active.screen.title}</p>
                <ul className="mt-4 space-y-2">
                  {active.screen.lines.map((row) => (
                    <li
                      key={row.label}
                      className="flex items-start justify-between gap-3 rounded-xl bg-white/10 px-3 py-2.5 text-sm"
                    >
                      <span className="text-white/60">{row.label}</span>
                      <span className="text-right font-medium">{row.value}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs leading-5 text-white/65">{active.screen.tip}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-black/5 bg-white">
          <div className="mx-auto w-full max-w-6xl px-5 py-16">
            <h2 className="text-2xl font-semibold tracking-tight">Who this page is for</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {WHO.map((item) => (
                <article key={item.title} className="rounded-3xl bg-[#f6f7fb] p-5">
                  <h3 className="font-semibold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-[#5c6370]">{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 py-16">
          <div className="rounded-3xl bg-primary px-6 py-10 text-primary-foreground md:px-10">
            <h2 className="max-w-2xl text-2xl font-semibold tracking-tight">
              Ready to try the real product?
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/80">
              Sign in, upload a sample API file, and open the report. If you only need
              to show someone the outcome, send them a share link from History.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={primaryHref}
                className="rounded-full bg-white px-5 py-2.5 text-sm font-medium text-primary"
              >
                {primaryLabel}
              </Link>
              <Link
                href="/"
                className="rounded-full border border-white/30 px-5 py-2.5 text-sm font-medium"
              >
                Back to home
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
