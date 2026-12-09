"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileSpreadsheet, Flag, Heart, Images, LayoutDashboard, ScrollText, Settings, ShieldCheck, UserCog, Users } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { BorgesLogo } from "@/components/brand/logo";

// Each module registers its entry here when it ships (docs/06-roadmap.md).
const nav = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, superAdminOnly: false },
  { href: "/admin/campaigns", label: "Campaigns", icon: Flag, superAdminOnly: false },
  { href: "/admin/moderation", label: "Moderation", icon: ShieldCheck, superAdminOnly: false },
  { href: "/admin/participants", label: "Participants", icon: Users, superAdminOnly: false },
  { href: "/admin/media", label: "Media library", icon: Images, superAdminOnly: false },
  { href: "/admin/votes", label: "Votes", icon: Heart, superAdminOnly: false },
  { href: "/admin/reports", label: "Reports", icon: FileSpreadsheet, superAdminOnly: false },
] as const;

const adminNav = [
  { href: "/admin/users", label: "Users", icon: UserCog, show: "super" },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText, show: "audit" },
  { href: "/admin/settings", label: "Settings", icon: Settings, show: "super" },
] as const;

export function AdminSidebar({
  isSuperAdmin,
  canViewAudit = isSuperAdmin,
  pendingReviews = 0,
}: {
  isSuperAdmin: boolean;
  canViewAudit?: boolean;
  pendingReviews?: number;
}) {
  const visibleAdminNav = adminNav.filter((item) => (item.show === "super" ? isSuperAdmin : canViewAudit));
  const pathname = usePathname();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-3 py-4">
        <BorgesLogo size={34} href="/admin" className="group-data-[collapsible=icon]:[&>span:last-child]:hidden" />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Manage</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {nav
                .filter((item) => !item.superAdminOnly || isSuperAdmin)
                .map(({ href, label, icon: Icon }) => {
                  const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton asChild isActive={active} tooltip={label}>
                        <Link href={href}>
                          <Icon />
                          <span>{label}</span>
                        </Link>
                      </SidebarMenuButton>
                      {href === "/admin/moderation" && pendingReviews > 0 && (
                        <SidebarMenuBadge aria-label={`${pendingReviews} waiting for review`}>{pendingReviews}</SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {visibleAdminNav.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>Administration</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {visibleAdminNav.map(({ href, label, icon: Icon }) => (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton asChild isActive={pathname.startsWith(href)} tooltip={label}>
                      <Link href={href}>
                        <Icon />
                        <span>{label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
