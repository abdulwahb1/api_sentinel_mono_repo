"use client";

import Link from "next/link";
import {
  BookOpen,
  CircleHelp,
  ExternalLink,
  Lightbulb,
  ListChecks,
  Shield,
} from "lucide-react";
import {
  EXTERNAL_LINKS,
  FAQ_ITEMS,
  GETTING_STARTED_STEPS,
  GLOSSARY_ITEMS,
  QUICK_LINKS,
  TROUBLESHOOTING_ITEMS,
} from "@/lib/help-content";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function HelpPage() {
  return (
    <div className="flex-1 overflow-y-auto py-6">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div className="space-y-1">
          <p className="text-sm font-medium text-primary">Documentation</p>
          <h1 className="text-2xl font-bold tracking-tight">Help</h1>
          <p className="text-sm text-muted-foreground">
            How to run scans, interpret results, and fix common issues.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ListChecks className="size-4" />
              Getting started
            </CardTitle>
            <CardDescription>
              Five steps from upload to security report
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ol className="space-y-4">
              {GETTING_STARTED_STEPS.map((step) => (
                <li key={step.step} className="flex gap-4">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                    {step.step}
                  </span>
                  <div>
                    <p className="font-medium">{step.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <Button asChild>
              <Link href="/dashboard/upload-api">Start a scan</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CircleHelp className="size-4" />
              FAQ
            </CardTitle>
            <CardDescription>Common questions from real usage</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {FAQ_ITEMS.map((item) => (
              <details
                key={item.id}
                className="group rounded-lg border bg-card px-4 py-3"
              >
                <summary className="cursor-pointer list-none font-medium marker:content-none [&::-webkit-details-marker]:hidden">
                  {item.question}
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {item.answer}
                </p>
              </details>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="size-4" />
              Security tests glossary
            </CardTitle>
            <CardDescription>What each attack type means</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              {GLOSSARY_ITEMS.map((item) => (
                <div
                  key={item.term}
                  className="rounded-lg border bg-muted/20 px-4 py-3"
                >
                  <dt className="font-medium">{item.term}</dt>
                  <dd className="mt-1 text-sm text-muted-foreground">
                    {item.definition}
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lightbulb className="size-4" />
              Troubleshooting
            </CardTitle>
            <CardDescription>When something does not work as expected</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
              {TROUBLESHOOTING_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="size-4" />
              Links
            </CardTitle>
            <CardDescription>Quick navigation and external resources</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <p className="mb-2 text-sm font-medium">In the app</p>
              <div className="flex flex-wrap gap-2">
                {QUICK_LINKS.map((link) => (
                  <Button key={link.href} asChild variant="outline" size="sm">
                    <Link href={link.href}>{link.label}</Link>
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">External</p>
              <ul className="space-y-2">
                {EXTERNAL_LINKS.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      {link.label}
                      <ExternalLink className="size-3.5" />
                    </a>
                    <p className="text-xs text-muted-foreground">
                      {link.description}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
