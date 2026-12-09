import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getPublicSupabase } from "@/lib/supabase/public";

export const PLATFORM_SETTINGS_TAG = "platform-settings";

export type PublicSettings = {
  supportEmail: string | null;
  defaultTimezone: string;
  maintenanceBanner: string | null;
};

/**
 * Public platform settings (anon-readable keys), cached and shared between
 * visitors. Saving a setting calls updateTag(PLATFORM_SETTINGS_TAG).
 */
export async function getPublicSettings(): Promise<PublicSettings> {
  "use cache";
  cacheTag(PLATFORM_SETTINGS_TAG);
  cacheLife("hours");
  const { data, error } = await getPublicSupabase().from("platform_settings").select("key, value");
  if (error) throw error;
  const value = (key: string) => data.find((row) => row.key === key)?.value;
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const email = text(value("support_email"));
  return {
    // The seeded placeholder isn't a real inbox: don't show it.
    supportEmail: email && !email.endsWith("@example.com") ? email : null,
    defaultTimezone: text(value("default_timezone")) ?? "UTC",
    maintenanceBanner: text(value("maintenance_banner")),
  };
}
