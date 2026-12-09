"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function CampaignTabs({ campaignId }: { campaignId: string }) {
  const pathname = usePathname();
  const base = `/admin/campaigns/${campaignId}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/weeks`, label: "Weeks & themes" },
    { href: `${base}/participants`, label: "Participants" },
    { href: `${base}/leaderboard`, label: "Leaderboard" },
    { href: `${base}/settings`, label: "Settings" },
    { href: `${base}/staff`, label: "Staff" },
  ];
  return (
    <nav aria-label="Campaign sections" className="-mb-px flex gap-1 overflow-x-auto border-b">
      {tabs.map((tab) => {
        const active = tab.href === base ? pathname === base : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
