import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/authz/session";
import { safeNext } from "@/lib/format";
import { BecomeParticipantForm } from "@/modules/participants/components/become-participant-form";
import { getMyParticipant } from "@/modules/participants/server/queries";

export const metadata: Metadata = { title: "Become a participant" };

async function Content({ searchParams }: { searchParams: PageProps<"/portal/become-participant">["searchParams"] }) {
  const user = await requireUser("/portal/become-participant");
  const params = await searchParams;
  const next = typeof params.next === "string" ? safeNext(params.next, "/portal/campaigns") : "/portal/campaigns";
  if (await getMyParticipant()) redirect(next);

  return (
    <Card className="max-w-xl">
      <CardContent className="pt-6">
        <BecomeParticipantForm
          defaults={{ fullName: user.profile.full_name, phone: user.profile.phone, bio: user.profile.bio }}
          next={next}
        />
      </CardContent>
    </Card>
  );
}

export default function BecomeParticipantPage({ searchParams }: PageProps<"/portal/become-participant">) {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Take part"
        title="Become a participant"
        description="A few details and you'll get your participant number, then you can join any open campaign."
      />
      <Suspense fallback={<PageSkeleton blocks={1} />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
