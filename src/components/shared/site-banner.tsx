import { Megaphone } from "lucide-react";
import { getPublicSettings } from "@/lib/platform-settings";

/** Site-wide notice set by super admins in Platform settings (cached; refreshed on save). */
export async function SiteBanner() {
  const { maintenanceBanner } = await getPublicSettings();
  if (!maintenanceBanner) return null;
  return (
    <div role="status" className="border-b border-brand-yellow bg-brand-yellow text-brand-ink">
      <p className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 text-sm font-medium sm:px-6">
        <Megaphone className="size-4 shrink-0" aria-hidden />
        {maintenanceBanner}
      </p>
    </div>
  );
}

export async function SupportContact() {
  const { supportEmail } = await getPublicSettings();
  if (!supportEmail) return null;
  return (
    <p>
      Questions?{" "}
      <a href={`mailto:${supportEmail}`} className="font-medium text-foreground underline-offset-4 hover:underline">
        {supportEmail}
      </a>
    </p>
  );
}
