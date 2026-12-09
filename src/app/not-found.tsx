import Link from "next/link";
import type { Metadata } from "next";
import { BorgesLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-24 text-center">
      <BorgesLogo size={48} />
      <div className="space-y-2">
        <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">404</p>
        <h1 className="font-display text-4xl font-semibold">We couldn&apos;t find that page</h1>
        <p className="mx-auto max-w-md text-muted-foreground">
          The campaign, entry or profile may have been removed, or the link has a typo.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href="/campaigns">Browse campaigns</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Home</Link>
        </Button>
      </div>
    </main>
  );
}
