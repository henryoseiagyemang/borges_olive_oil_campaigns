import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { serverEnv } from "@/lib/env.server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";
import { DEVICE_COOKIE, readDevice, voterKey } from "@/modules/voting/identity";
import type { VoterState } from "@/modules/voting/lib";

const ids = z.array(z.uuid()).min(1).max(100);

/** Which of these entries this browser (or signed-in account) has voted for, plus public totals. */
export async function GET(request: NextRequest) {
  const parsed = ids.safeParse((request.nextUrl.searchParams.get("ids") ?? "").split(",").filter(Boolean));
  if (!parsed.success) return NextResponse.json({ voted: [], counts: {} } satisfies VoterState);

  const env = serverEnv();
  const deviceId = readDevice(request.cookies.get(DEVICE_COOKIE)?.value, env.VOTE_DEVICE_SECRET);
  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub ?? null;

  const keys = [
    ...(deviceId ? [voterKey({ deviceId, salt: env.VOTE_HASH_SALT })] : []),
    ...(userId ? [`u:${userId}`] : []),
  ];
  const { data } = await getAdminSupabase().rpc("voter_state", { p_voter_keys: keys, p_submissions: parsed.data });
  const state: VoterState = { voted: [], counts: {} };
  for (const row of data ?? []) {
    if (row.voted) state.voted.push(row.submission_id);
    state.counts[row.submission_id] = row.votes ?? null;
  }
  return NextResponse.json(state, { headers: { "Cache-Control": "private, no-store" } });
}
