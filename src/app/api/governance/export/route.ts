import { corsPreflight } from "@/lib/http";
import { exportAuditReport, reportToCsv } from "@/lib/store";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "json";
  const report = await exportAuditReport();
  if (format === "csv") {
    return new Response(reportToCsv(report), {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=ta-ops-audit-report.csv",
        "cache-control": "private, no-store",
      },
    });
  }
  return new Response(JSON.stringify(report, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": "attachment; filename=ta-ops-audit-report.json",
      "cache-control": "private, no-store",
    },
  });
}
