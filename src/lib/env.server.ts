import "server-only";
import { z } from "zod";

/**
 * Server-only secrets. Importing this file from a client component fails the build
 * (via "server-only"), which keeps secrets out of browser bundles.
 */
const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  JOBS_SECRET: z.string().min(16),
  TURNSTILE_SECRET_KEY: z.string().min(10),
  VOTE_HASH_SALT: z.string().min(32),
  VOTE_DEVICE_SECRET: z.string().min(32),
});

let cached: z.infer<typeof serverSchema> | null = null;

export function serverEnv() {
  cached ??= serverSchema.parse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    JOBS_SECRET: process.env.JOBS_SECRET,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
    VOTE_HASH_SALT: process.env.VOTE_HASH_SALT,
    VOTE_DEVICE_SECRET: process.env.VOTE_DEVICE_SECRET,
  });
  return cached;
}
