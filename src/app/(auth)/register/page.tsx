import Link from "next/link";
import type { Metadata } from "next";
import { Check } from "lucide-react";
import { GoogleSignInButton } from "@/modules/auth";
import { AuthHeading } from "../auth-heading";

export const metadata: Metadata = { title: "Join" };

const perks = ["Join campaigns and submit photos and videos", "Track your weekly and overall rankings", "Get notified when new themes go live"];

export default function RegisterPage() {
  return (
    <>
      <AuthHeading title="Take part" description="Create your participant account in one step with Google." />
      <ul className="mb-6 space-y-2 text-sm">
        {perks.map((perk) => (
          <li key={perk} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-brand-olive" />
            {perk}
          </li>
        ))}
      </ul>
      <GoogleSignInButton next="/portal" label="Sign up with Google" />
      <p className="mt-4 text-center text-xs text-muted-foreground">
        We only use your name and email address from Google. You don&apos;t need an account to vote.
      </p>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already joined?{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
