"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Flag, Images, LayoutDashboard, Trophy, Upload, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

// Items are added here as each portal module ships (see docs/06-roadmap.md).
const items = [
  { href: "/portal", label: "Dashboard", icon: LayoutDashboard },
  { href: "/portal/campaigns", label: "Campaigns", icon: Flag },
  { href: "/portal/submit", label: "Submit", icon: Upload },
  { href: "/portal/submissions", label: "My entries", icon: Images },
  { href: "/portal/performance", label: "Performance", icon: Trophy },
  { href: "/portal/notifications", label: "Notifications", icon: Bell },
  { href: "/portal/profile", label: "Profile", icon: UserRound },
] as const;

export function PortalNav({ unread }: { unread: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Portal" className="flex gap-1 overflow-x-auto md:flex-col">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/portal" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            {label}
            {label === "Notifications" && unread > 0 && (
              <span className="ml-auto rounded-full bg-primary px-1.5 text-[0.7rem] font-semibold text-primary-foreground tabular">
                {unread}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
