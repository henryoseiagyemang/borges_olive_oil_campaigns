"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ExternalLink, Images } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { ParticipantAvatar } from "@/modules/participants/components/participant-avatar";
import { VoteButton } from "@/modules/voting/components/vote-button";
import { useVoting } from "@/modules/voting/components/voting-provider";
import { loadGalleryPage, loadPublicEntry } from "../actions";
import type { GalleryCursor, GalleryFilters, GalleryItem, PublicEntry } from "../lib";
import { EntryCardContent } from "./entry-card";
import { EntryViewer } from "./entry-viewer";

/** Masonry-free responsive grid with infinite scroll and a quick-view lightbox. */
export function GalleryGrid({
  campaignId,
  filters,
  initialItems,
  initialCursor,
  votingWeekIds = [],
}: {
  campaignId: string;
  filters: GalleryFilters;
  initialItems: GalleryItem[];
  initialCursor: GalleryCursor | null;
  /** Weeks currently open for voting (vote buttons are enabled only for these). */
  votingWeekIds?: string[];
}) {
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [loading, startLoading] = useTransition();
  const [open, setOpen] = useState<GalleryItem | null>(null);
  const [entry, setEntry] = useState<PublicEntry | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const { track } = useVoting();
  const votingOpen = (item: GalleryItem) => votingWeekIds.includes(item.campaign_week_id);

  // Load this browser's vote state (and public totals) for every loaded entry.
  useEffect(() => {
    track(items.map((i) => i.submission_id));
  }, [items, track]);

  // Infinite scroll: load the next page when the sentinel nears the viewport.
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !cursor) return;
    const observer = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || loading) return;
        startLoading(async () => {
          const page = await loadGalleryPage({ campaignId, filters, cursor });
          setItems((prev) => [
            ...prev,
            ...page.items.filter((i) => !prev.some((p) => p.submission_id === i.submission_id)),
          ]);
          setCursor(page.nextCursor);
        });
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [campaignId, filters, cursor, loading]);

  function show(item: GalleryItem) {
    setOpen(item);
    setEntry(null);
    void loadPublicEntry(item.submission_id).then((e) => setEntry(e));
  }

  if (items.length === 0) {
    return (
      <Empty className="bg-card border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Images />
          </EmptyMedia>
          <EmptyTitle>No entries to show</EmptyTitle>
          <EmptyDescription>
            {filters.q || filters.type || filters.week
              ? "Nothing matches these filters. Try clearing them."
              : "Approved entries appear here as soon as the campaign team reviews them."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        {items.map((item) => (
          <li key={item.submission_id} className="relative">
            <button
              type="button"
              onClick={() => show(item)}
              className="group bg-card focus-visible:ring-ring/50 block w-full overflow-hidden rounded-2xl border text-left transition-shadow hover:shadow-lg focus-visible:ring-3 focus-visible:outline-none"
              aria-label={`${item.title} by ${item.full_name}`}
            >
              <EntryCardContent item={item} />
            </button>
            <div className="absolute right-2 bottom-[4.25rem]">
              <VoteButton
                submissionId={item.submission_id}
                votingOpen={votingOpen(item)}
                size="sm"
                className="shadow-md"
              />
            </div>
          </li>
        ))}
      </ul>
      <div ref={sentinel} aria-hidden className="h-px" />
      {loading && (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      )}
      {!cursor && items.length > 12 && (
        <p className="text-muted-foreground py-6 text-center text-sm">You&apos;ve seen every entry.</p>
      )}

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-2xl">{open.title}</DialogTitle>
                <DialogDescription>
                  Week {open.week_number}: {open.theme_title}
                </DialogDescription>
              </DialogHeader>
              {entry ? <EntryViewer entry={entry} /> : <Skeleton className="aspect-[4/3] w-full rounded-xl" />}
              {open.caption && <p className="text-sm whitespace-pre-line">{open.caption}</p>}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <Link href={`/p/${open.participant_number}`} className="flex items-center gap-2.5 hover:underline">
                  <ParticipantAvatar name={open.full_name} path={open.avatar_path} />
                  <span>
                    <span className="block text-sm font-semibold">{open.full_name}</span>
                    <span className="text-muted-foreground block font-mono text-xs">{open.participant_number}</span>
                  </span>
                </Link>
                <div className="flex flex-wrap items-center gap-2">
                  <VoteButton submissionId={open.submission_id} votingOpen={votingOpen(open)} />
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/entries/${open.submission_id}`}>
                      Open entry page <ExternalLink />
                    </Link>
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
