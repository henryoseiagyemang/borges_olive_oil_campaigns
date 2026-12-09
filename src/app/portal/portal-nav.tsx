"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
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
  const reduce = useReducedMotion();
  return (
    <nav aria-label="Portal" className="isolate flex gap-1 overflow-x-auto md:flex-col">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/portal" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "pressable relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap",
              active ? "text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {/* One highlight that slides to the active item (state indication, 240ms). */}
            {active && (
              <motion.span
                layoutId="portal-nav-active"
                aria-hidden
                className="absolute inset-0 -z-10 rounded-lg bg-secondary"
                transition={reduce ? { duration: 0 } : { duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
              />
            )}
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
