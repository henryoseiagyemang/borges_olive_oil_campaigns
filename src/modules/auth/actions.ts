"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getServerSupabase } from "@/lib/supabase/server";
import { fail, fromDb, fromZod, ok, type Result } from "@/lib/errors";
import { profileSchema } from "./schemas";

// Sign-in itself happens in the browser (GoogleSignInButton → Supabase OAuth → /auth/confirm).

export async function updateProfile(input: unknown): Promise<Result> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);

  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return fail("unauthenticated", "Please sign in again.");

  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone || null, bio: parsed.data.bio || null })
    .eq("id", userId);
  if (error) return fromDb(error);

  revalidatePath("/portal", "layout");
  return ok(undefined);
}

export async function signOut() {
  const supabase = await getServerSupabase();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}
