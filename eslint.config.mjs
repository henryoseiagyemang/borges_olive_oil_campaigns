import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The service-role client and server secrets must never reach browser bundles.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/supabase/admin.ts", "src/app/api/**", "src/modules/*/server/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "@/lib/supabase/admin", message: "Service-role client: only allowed in server/ services and API routes." },
            { name: "@/lib/env.server", message: "Server secrets: only allowed in server/ services and API routes." },
          ],
        },
      ],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "src/components/ui/**", "supabase/functions/**"]),
]);

export default eslintConfig;
