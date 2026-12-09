import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { toCsv } from "@/lib/csv";
import { buildXlsx } from "@/lib/xlsx";
import { REPORT_KEYS, type ReportKey } from "@/modules/analytics/reports";
import { buildReport } from "@/modules/analytics/server/report-data";
import { slug } from "@/modules/media/lib";

/**
 * Report downloads: GET /api/reports/{type}?campaign={id}&format=csv|xlsx
 * Campaign admins / super admins only (reports contain personal data). Every
 * download is recorded in the audit log.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/reports/[type]">) {
  const { type } = await params;
  const query = z
    .object({ campaign: z.uuid(), format: z.enum(["csv", "xlsx"]).default("csv") })
    .safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!REPORT_KEYS.includes(type as ReportKey) || !query.success) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const { campaign, format } = query.data;

  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { data: isAdmin } = await supabase.rpc("is_campaign_admin", { p_campaign: campaign });
  if (!isAdmin) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const sheets = await buildReport(type as ReportKey, campaign);
  const rowCount = sheets[0]?.rows.length ?? 0;
  await supabase.rpc("log_report_export", { p_campaign: campaign, p_report: type, p_format: format, p_rows: rowCount });

  const { data: c } = await supabase.from("campaigns").select("slug").eq("id", campaign).maybeSingle();
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `${slug(c?.slug ?? "campaign")}-${type}-${stamp}.${format}`;

  const body =
    format === "xlsx"
      ? buildXlsx(sheets)
      : // UTF-8 BOM so Excel opens accented names correctly.
        new TextEncoder().encode(
          "﻿" +
            toCsv(
              sheets[0].rows.map((r) => Object.fromEntries(sheets[0].columns.map((c, i) => [c, r[i]]))),
              sheets[0].columns,
            ),
        );

  return new NextResponse(new Blob([body]), {
    headers: {
      "Content-Type":
        format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
