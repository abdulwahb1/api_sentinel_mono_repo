import type { ScanReport } from "@/lib/api/types";
import { formatAttackType } from "@/lib/report-utils";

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

function buildPrintableHtml(report: ScanReport) {
  const summary = report.summary;
  const findings = report.results?.findings ?? [];
  const rows = findings
    .map((f) => {
      const vuln = f.is_vulnerability ? "Yes" : "No";
      return `<tr>
        <td>${escapeHtml(f.endpoint ?? "—")}</td>
        <td>${escapeHtml(formatAttackType(f.attack_type))}</td>
        <td>${escapeHtml(f.severity ?? "—")}</td>
        <td>${vuln}</td>
        <td>${escapeHtml(String(f.status_code ?? "—"))}</td>
        <td>${escapeHtml(f.reason ?? "—")}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>API Sentinel Report ${escapeHtml(report.id ?? "")}</title>
  <style>
    @media print {
      body { margin: 12mm; }
    }
    body { font-family: system-ui, sans-serif; margin: 24px; color: #111; }
    h1 { font-size: 20px; margin-bottom: 4px; }
    .meta { color: #555; font-size: 13px; margin-bottom: 20px; }
    .stats { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
    .stat { border: 1px solid #ddd; border-radius: 8px; padding: 12px 16px; min-width: 120px; }
    .stat strong { display: block; font-size: 22px; }
    .stat span { font-size: 11px; color: #666; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #ddd; padding: 8px; text-align: left; vertical-align: top; }
    th { background: #f4f4f5; }
  </style>
</head>
<body>
  <h1>API Sentinel — Security Scan Report</h1>
  <p class="meta">
    Report ID: ${escapeHtml(report.id ?? "—")}<br/>
    Target: ${escapeHtml(summary?.target_base_url ?? "—")}<br/>
    Generated: ${escapeHtml(report.created_at ?? new Date().toISOString())}
  </p>
  <div class="stats">
    <div class="stat"><strong>${summary?.endpoints_total ?? 0}</strong><span>Endpoints</span></div>
    <div class="stat"><strong>${summary?.test_cases_total ?? 0}</strong><span>Test cases</span></div>
    <div class="stat"><strong>${summary?.vulnerabilities_total ?? 0}</strong><span>Vulnerabilities</span></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Endpoint</th><th>Test</th><th>Severity</th><th>Vuln</th><th>HTTP</th><th>Reason</th>
      </tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="6">No findings</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

/** Opens the system print dialog (Save as PDF) without a new browser tab. */
export function downloadReportPdf(report: ScanReport) {
  const html = buildPrintableHtml(report);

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

  // Brief delay so layout is ready before print (Safari/Firefox).
  requestAnimationFrame(() => {
    setTimeout(() => {
      win.focus();
      win.print();
    }, 150);
  });
}

/** Offline fallback: downloadable HTML report (open in browser → Print → Save as PDF). */
export function downloadReportHtml(report: ScanReport) {
  const id = report.id || "report";
  downloadBlob(
    `api-sentinel-${id}.html`,
    buildPrintableHtml(report),
    "text/html;charset=utf-8",
  );
}
