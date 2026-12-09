"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Sticky campaign bar shared by the overview, gallery and leaderboard pages.
 * The active tab's underline is one element per tab that scales in from the
 * left, so switching tabs reads as the line moving (transform only).
 * "Take part" stays in reach on phones while the visitor scrolls.
 */
export function CampaignNav({
  slug,
  title,
  canJoin,
}: {
  slug: string;
  title: string;
  canJoin: boolean;
}) {
  const pathname = usePathname();
  const base = `/campaigns/${slug}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/gallery`, label: "Gallery" },
    { href: `${base}/leaderboard`, label: "Leaderboard" },
  ];

  return (
    <nav
      aria-label={`${title} sections`}
      className="sticky top-16 z-30 border-b border-border/70 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70"
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <ul className="-mx-1 flex h-full min-w-0 items-stretch overflow-x-auto">
          {tabs.map((tab) => {
            const active = pathname === tab.href;
            return (
              <li key={tab.href} className="flex">
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex items-center px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150",
                    active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-x-3 -bottom-px h-0.5 origin-left rounded-full bg-primary transition-transform duration-300 ease-(--ease-out-strong)",
                      active ? "scale-x-100" : "scale-x-0",
                    )}
                  />
                </Link>
              </li>
            );
          })}
        </ul>
        {canJoin && (
          <Button asChild size="sm" className="h-9 shrink-0 rounded-lg px-3.5">
            <Link href={`/portal/campaigns?join=${slug}`}>
              Take part <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        )}
      </div>
    </nav>
  );
}
