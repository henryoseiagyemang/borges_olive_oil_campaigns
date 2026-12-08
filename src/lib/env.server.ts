import "server-only";
import { z } from "zod";

/**
 * Server-only secrets. Importing this file from a client component fails the build
 * (via "server-only"), which keeps the service-role key out of browser bundles.
 */
const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  JOBS_SECRET: z.string().min(16),
});

let cached: z.infer<typeof serverSchema> | null = null;

export function serverEnv() {
  cached ??= serverSchema.parse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    JOBS_SECRET: process.env.JOBS_SECRET,
  });
  return cached;
}
