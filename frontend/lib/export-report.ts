import type { ScanReport, SeverityCounts } from "@/lib/api/types";
import { formatAttackType } from "@/lib/report-utils";

const BRAND = {
  primary: "#103fd3",
  primaryLight: "#e8eeff",
  green: "#38c793",
  text: "#18181b",
  muted: "#71717a",
  border: "#e4e4e7",
  surface: "#f4f4f5",
} as const;

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function downloadReportJson(report: ScanReport) {
  const id = report.id || "report";
  downloadBlob(
    `api-sentinel-${id}.json`,
    JSON.stringify(report, null, 2),
    "application/json",
  );
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatReportDate(value: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function severityStyle(severity: string | undefined) {
  const level = (severity ?? "").toUpperCase();
  if (level === "CRITICAL") {
    return "background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;";
  }
  if (level === "HIGH") {
    return "background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;";
  }
  if (level === "MEDIUM" || level === "MED") {
    return "background:#fffbeb;color:#b45309;border:1px solid #fde68a;";
  }
  if (level === "LOW") {
    return "background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;";
  }
  return `background:${BRAND.surface};color:${BRAND.muted};border:1px solid ${BRAND.border};`;
}

function scanStatusLabel(
  vulnTotal: number,
  severityCounts: SeverityCounts = {},
  scanInconclusive = false,
) {
  if (scanInconclusive) {
    return {
      title: "Scan inconclusive — target unreachable",
      tone: "#b45309",
      bg: "#fffbeb",
    };
  }
  const critical = Number(severityCounts.CRITICAL ?? 0);
  const high = Number(severityCounts.HIGH ?? 0);
  if (critical > 0) {
    return { title: "Critical issues found", tone: "#b91c1c", bg: "#fef2f2" };
  }
  if (high > 0 || vulnTotal > 0) {
    return { title: "Issues require attention", tone: "#c2410c", bg: "#fff7ed" };
  }
  return { title: "Scan complete — no issues", tone: "#047857", bg: "#ecfdf5" };
}

async function getLogoDataUrl(): Promise<string | null> {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const response = await fetch("/api-sentinel-logo-1.png");
    if (!response.ok) {
      return null;
    }
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function buildPrintableHtml(report: ScanReport, logoDataUrl: string | null) {
  const summary = report.summary;
  const findings = report.results?.findings ?? [];
  const vulnTotal = summary?.vulnerabilities_total ?? 0;
  const severityCounts = summary?.severity_counts ?? {};
  const status = scanStatusLabel(
    vulnTotal,
    severityCounts,
    summary?.scan_inconclusive,
  );

  const severitySummary = ["CRITICAL", "HIGH", "MEDIUM", "LOW"]
    .map((level) => {
      const count = Number(severityCounts[level as keyof SeverityCounts] ?? 0);
      if (!count) {
        return "";
      }
      return `<span class="severity-pill" style="${severityStyle(level)}">${level}: ${count}</span>`;
    })
    .filter(Boolean)
    .join("");

  const rows = findings
    .map((f) => {
      const vuln = f.is_vulnerability ? "Yes" : "No";
      const severity = f.severity
        ? `<span class="severity-pill" style="${severityStyle(f.severity)}">${escapeHtml(f.severity)}</span>`
        : "—";
      return `<tr>
        <td>${escapeHtml(f.endpoint ?? "—")}</td>
        <td>${escapeHtml(formatAttackType(f.attack_type))}</td>
        <td>${severity}</td>
        <td>${vuln}</td>
        <td>${escapeHtml(String(f.status_code ?? "—"))}</td>
        <td>${escapeHtml(f.reason ?? "—")}</td>
      </tr>`;
    })
    .join("");

  const logoMarkup = logoDataUrl
    ? `<img src="${logoDataUrl}" alt="API Sentinel" class="brand-logo" />`
    : `<div class="brand-wordmark"><span class="brand-api">API</span><span class="brand-sentinel">Sentinel</span></div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>API Sentinel Report ${escapeHtml(report.id ?? "")}</title>
  <style>
    @page { margin: 14mm; }
    @media print {
      body { margin: 0; }
      .page-footer { position: fixed; bottom: 0; left: 0; right: 0; }
    }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      margin: 0;
      color: ${BRAND.text};
      background: #fff;
      font-size: 13px;
      line-height: 1.45;
    }
    .page {
      max-width: 900px;
      margin: 0 auto;
      padding: 28px 32px 48px;
    }
    .brand-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 20px;
      margin-bottom: 24px;
      border-bottom: 3px solid ${BRAND.primary};
    }
    .brand-logo { height: 36px; width: auto; display: block; }
    .brand-wordmark { font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
    .brand-api { color: rgba(16, 63, 211, 0.75); }
    .brand-sentinel { color: ${BRAND.primary}; }
    .brand-tagline {
      font-size: 11px;
      color: ${BRAND.muted};
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-top: 4px;
    }
    .report-type {
      text-align: right;
      font-size: 11px;
      color: ${BRAND.muted};
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .report-type strong {
      display: block;
      font-size: 15px;
      color: ${BRAND.primary};
      letter-spacing: 0;
      text-transform: none;
      margin-top: 2px;
    }
    .status-banner {
      border-radius: 12px;
      padding: 16px 18px;
      margin-bottom: 20px;
      border: 1px solid ${BRAND.border};
      background: ${status.bg};
    }
    .status-banner h1 {
      margin: 0 0 6px;
      font-size: 20px;
      color: ${status.tone};
    }
    .status-banner p { margin: 0; color: ${BRAND.muted}; font-size: 13px; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 24px;
      margin-bottom: 20px;
      font-size: 12px;
    }
    .meta-grid dt { color: ${BRAND.muted}; margin: 0 0 2px; }
    .meta-grid dd { margin: 0; font-weight: 500; word-break: break-all; }
    .stats {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .stat {
      flex: 1;
      min-width: 120px;
      border: 1px solid ${BRAND.border};
      border-radius: 10px;
      padding: 12px 14px;
      background: ${BRAND.surface};
    }
    .stat strong {
      display: block;
      font-size: 24px;
      color: ${BRAND.primary};
      line-height: 1.1;
    }
    .stat span {
      font-size: 10px;
      color: ${BRAND.muted};
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .severity-row { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 22px; }
    .severity-pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      white-space: nowrap;
    }
    h2.section-title {
      font-size: 14px;
      margin: 0 0 10px;
      color: ${BRAND.text};
    }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td {
      border: 1px solid ${BRAND.border};
      padding: 8px 10px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: ${BRAND.primaryLight};
      color: ${BRAND.primary};
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    tr:nth-child(even) td { background: #fafafa; }
    .page-footer {
      margin-top: 32px;
      padding-top: 14px;
      border-top: 1px solid ${BRAND.border};
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 10px;
      color: ${BRAND.muted};
    }
    .footer-brand { color: ${BRAND.primary}; font-weight: 600; }
  </style>
</head>
<body>
  <div class="page">
    <header class="brand-header">
      <div>
        ${logoMarkup}
        <p class="brand-tagline">Automated API security testing</p>
      </div>
      <div class="report-type">
        Security scan report
        <strong>${escapeHtml(formatReportDate(report.created_at ?? new Date().toISOString()))}</strong>
      </div>
    </header>

    <section class="status-banner">
      <h1>${escapeHtml(status.title)}</h1>
      <p>${vulnTotal} vulnerabilit${vulnTotal === 1 ? "y" : "ies"} across ${summary?.endpoints_total ?? 0} endpoint(s)</p>
    </section>

    <dl class="meta-grid">
      <div><dt>Report ID</dt><dd>${escapeHtml(report.id ?? "—")}</dd></div>
      <div><dt>Target API</dt><dd>${escapeHtml(summary?.target_base_url ?? "—")}</dd></div>
    </dl>

    <div class="stats">
      <div class="stat"><strong>${summary?.endpoints_total ?? 0}</strong><span>Endpoints</span></div>
      <div class="stat"><strong>${summary?.test_cases_total ?? 0}</strong><span>Test cases</span></div>
      <div class="stat"><strong>${vulnTotal}</strong><span>Vulnerabilities</span></div>
    </div>

    ${severitySummary ? `<div class="severity-row">${severitySummary}</div>` : ""}

    <h2 class="section-title">Findings</h2>
    <table>
      <thead>
        <tr>
          <th>Endpoint</th><th>Test</th><th>Severity</th><th>Vuln</th><th>HTTP</th><th>Reason</th>
        </tr>
      </thead>
      <tbody>${rows || '<tr><td colspan="6">No findings recorded</td></tr>'}</tbody>
    </table>

    <footer class="page-footer">
      <span><span class="footer-brand">API Sentinel</span> — Confidential security report</span>
      <span>${escapeHtml(process.env.NEXT_PUBLIC_SITE_URL?.replace(/^https?:\/\//, "") ?? "api-sentinel")}</span>
    </footer>
  </div>
</body>
</html>`;
}

function printHtml(html: string) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "API Sentinel report print view");
  iframe.setAttribute(
    "style",
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;",
  );
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = iframe.contentDocument ?? win?.document;
  if (!win || !doc) {
    iframe.remove();
    throw new Error("Could not prepare the print view.");
  }

  const cleanup = () => {
    iframe.remove();
  };

  win.onafterprint = cleanup;
  setTimeout(cleanup, 120_000);

  doc.open();
  doc.write(html);
  doc.close();

  requestAnimationFrame(() => {
    setTimeout(() => {
      win.focus();
      win.print();
    }, 200);
  });
}

/** Opens the system print dialog (Save as PDF) without a new browser tab. */
export async function downloadReportPdf(report: ScanReport) {
  const logoDataUrl = await getLogoDataUrl();
  const html = buildPrintableHtml(report, logoDataUrl);
  printHtml(html);
}

/** Offline fallback: downloadable HTML report (open in browser → Print → Save as PDF). */
export async function downloadReportHtml(report: ScanReport) {
  const id = report.id || "report";
  const logoDataUrl = await getLogoDataUrl();
  downloadBlob(
    `api-sentinel-${id}.html`,
    buildPrintableHtml(report, logoDataUrl),
    "text/html;charset=utf-8",
  );
}
