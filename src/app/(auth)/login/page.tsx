import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { GoogleSignInButton } from "@/modules/auth";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthHeading } from "../auth-heading";

export const metadata: Metadata = { title: "Sign in" };

const errors: Record<string, string> = {
  link_invalid: "That sign-in link is invalid or has expired. Please try again.",
  access_denied: "Google sign-in was cancelled.",
  oauth_failed: "We couldn't complete Google sign-in. Please try again.",
};

async function SignInWithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const error = typeof params.error === "string" ? (errors[params.error] ?? errors.oauth_failed) : undefined;
  return (
    <>
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <GoogleSignInButton next={next} />
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <AuthHeading title="Welcome back" description="Sign in with your Google account to manage your entries." />
      <Suspense fallback={<Skeleton className="h-12 w-full" />}>
        <SignInWithParams searchParams={searchParams} />
      </Suspense>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Just want to vote? You don&apos;t need an account.{" "}
        <Link href="/" className="font-medium text-primary underline-offset-4 hover:underline">
          Browse campaigns
        </Link>
      </p>
    </>
  );
}
