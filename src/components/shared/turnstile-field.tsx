"use client";

import { Turnstile } from "@marsidev/react-turnstile";
import { useTheme } from "next-themes";
import { publicEnv } from "@/lib/env";

/**
 * Cloudflare Turnstile widget. The token is passed to Supabase Auth (or the
 * /api/votes route), which verifies it server-side. Tokens are single-use:
 * remount the widget (change its `key`) after a failed submission.
 */
export function TurnstileField({ onToken, action }: { onToken: (token: string) => void; action?: string }) {
  const { resolvedTheme } = useTheme();
  return (
    <Turnstile
      siteKey={publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
      onSuccess={onToken}
      onExpire={() => onToken("")}
      onError={() => onToken("")}
      options={{
        action,
        theme: resolvedTheme === "dark" ? "dark" : "light",
        size: "flexible",
        appearance: "interaction-only",
      }}
    />
  );
}
