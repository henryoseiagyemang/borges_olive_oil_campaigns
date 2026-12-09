"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge, type Tone } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { formatBytes } from "@/modules/submissions/lib";
import { getExportDownloads, resumeExport } from "../actions";
import type { ExportRow } from "../server/queries";

const STATUS: Record<string, { label: string; tone: Tone }> = {
  queued: { label: "Queued", tone: "info" },
  processing: { label: "Preparing", tone: "info" },
  ready: { label: "Ready", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  expired: { label: "Expired", tone: "neutral" },
};

export function ExportHistory({ rows, currentUserId }: { rows: ExportRow[]; currentUserId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const active = rows.some((r) => r.status === "queued" || r.status === "processing");

  // Refresh progress while an export is running.
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => router.refresh(), 5000);
    return () => window.clearInterval(id);
  }, [active, router]);

  const download = (id: string) =>
    start(async () => {
      const result = await getExportDownloads(id);
      if (!result.ok) return void toast.error(result.error.message);
      // Stagger the downloads so browsers don't block them as pop-ups.
      result.data.forEach((link, i) =>
        window.setTimeout(() => {
          const a = document.createElement("a");
          a.href = link.url;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }, i * 800),
      );
      if (result.data.length > 1) toast.message(`Downloading ${result.data.length} ZIP files`);
    });

  return (
    <Card className="overflow-hidden p-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Export</TableHead>
            <TableHead className="hidden md:table-cell">Requested</TableHead>
            <TableHead>Progress</TableHead>
            <TableHead className="w-40 text-right" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const done = r.parts.filter((p) => p.status === "done").length;
            const total = r.parts.length;
            const percent = total ? Math.round((done / total) * 100) : 0;
            return (
              <TableRow key={r.id}>
                <TableCell>
                  <p className="font-medium">
                    {r.campaigns?.title} ·{" "}
                    {r.scope === "campaign" ? "Whole campaign" : r.scope === "week" ? `Week ${r.campaign_weeks?.week_number}` : "Selected files"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.file_count} files · {formatBytes(Number(r.total_bytes))}
                    {total > 1 && ` · ${total} ZIP files`}
                  </p>
                  {r.error && r.status !== "ready" && <p className="text-xs text-destructive">{r.error}</p>}
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                  {formatDateTime(r.created_at)}
                  <br />
                  {r.requested_by === currentUserId ? "by you" : "by another admin"}
                </TableCell>
                <TableCell className="min-w-40">
                  <div className="space-y-1.5">
                    <StatusBadge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusBadge>
                    {(r.status === "queued" || r.status === "processing") && (
                      <div className="flex items-center gap-2">
                        <Progress value={percent} className="h-1.5 w-28" />
                        <span className="text-xs text-muted-foreground tabular">
                          {total ? `${done}/${total}` : "planning"}
                        </span>
                      </div>
                    )}
                    {r.status === "ready" && r.expires_at && (
                      <p className="text-xs text-muted-foreground">Available until {formatDateTime(r.expires_at)}</p>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  {r.status === "ready" && (
                    <Button size="sm" onClick={() => download(r.id)} disabled={pending}>
                      {pending ? <Spinner /> : <Download />} Download
                    </Button>
                  )}
                  {(r.status === "queued" || r.status === "processing") && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const result = await resumeExport(r.id);
                          if (!result.ok) toast.error(result.error.message);
                          else toast.success("Export resumed");
                        })
                      }
                    >
                      <RotateCw /> Resume
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
