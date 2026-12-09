"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { avatarUrl } from "@/lib/storage";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Client variant of ParticipantAvatar for components that update the photo live. */
export function ParticipantAvatarClient({ name, path, className }: { name: string; path: string | null; className?: string }) {
  const src = avatarUrl(path);
  return (
    <Avatar className={cn("size-9", className)}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback className="bg-brand-yellow font-semibold text-brand-ink">{initials(name)}</AvatarFallback>
    </Avatar>
  );
}
