import { after, NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { serverEnv } from "@/lib/env.server";
import { kickExport, runExportStep } from "@/modules/media/server/export-runner";

export const maxDuration = 300;

/**
 * Background job endpoint for media exports. Protected by JOBS_SECRET (only
 * our own server calls it). Responds 202 immediately and processes the next
 * batch of ZIP parts after responding; if work remains it calls itself again.
 */
export async function POST(request: NextRequest) {
  const expected = Buffer.from(`Bearer ${serverEnv().JOBS_SECRET}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = z.object({ exportId: z.uuid() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const { exportId } = parsed.data;
  after(async () => {
    const { more } = await runExportStep(exportId);
    if (more) await kickExport(exportId);
  });
  return NextResponse.json({ accepted: true }, { status: 202 });
}
