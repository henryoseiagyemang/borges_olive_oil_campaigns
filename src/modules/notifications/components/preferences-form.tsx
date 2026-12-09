"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import type { NotificationType } from "@/types/notifications";
import { saveNotificationPreferences } from "../actions";
import { CONFIGURABLE_TYPES, NOTIFICATION_TYPES } from "../lib";
import { NotificationIcon } from "./notification-icon";

const GROUPS: { title: string; description: string; audience: "everyone" | "participants" | "staff" }[] = [
  { title: "Campaign news", description: "Announcements for everyone.", audience: "everyone" },
  { title: "Your entries", description: "Updates about campaigns you've joined.", audience: "participants" },
  { title: "Staff", description: "For campaign administrators.", audience: "staff" },
];

export function PreferencesForm({ muted: initialMuted, isStaff }: { muted: string[]; isStaff: boolean }) {
  const [muted, setMuted] = useState(new Set(initialMuted));
  const [saved, setSaved] = useState(new Set(initialMuted));
  const [pending, start] = useTransition();
  const dirty = muted.size !== saved.size || [...muted].some((t) => !saved.has(t));

  return (
    <div className="space-y-6">
      {GROUPS.filter((g) => g.audience !== "staff" || isStaff).map((group) => (
        <Card key={group.title}>
          <CardHeader>
            <CardTitle>{group.title}</CardTitle>
            <CardDescription>{group.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {CONFIGURABLE_TYPES.filter((t) => NOTIFICATION_TYPES[t].audience === group.audience).map((type: NotificationType) => {
                const meta = NOTIFICATION_TYPES[type];
                const id = `pref-${type}`;
                return (
                  <li key={type} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                    <NotificationIcon type={type} />
                    <label htmlFor={id} className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{meta.label}</span>
                      <span className="block text-sm text-muted-foreground">{meta.description}</span>
                    </label>
                    <Switch
                      id={id}
                      checked={!muted.has(type)}
                      onCheckedChange={(on) =>
                        setMuted((prev) => {
                          const next = new Set(prev);
                          if (on) next.delete(type);
                          else next.add(type);
                          return next;
                        })
                      }
                    />
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ))}
      <p className="text-sm text-muted-foreground">
        These settings control in-app notifications. Important account notices are always delivered.
      </p>
      <Button
        disabled={!dirty || pending}
        onClick={() =>
          start(async () => {
            const result = await saveNotificationPreferences([...muted]);
            if (!result.ok) return void toast.error(result.error.message);
            setSaved(new Set(muted));
            toast.success("Notification settings saved");
          })
        }
      >
        {pending && <Spinner />}
        Save settings
      </Button>
    </div>
  );
}
