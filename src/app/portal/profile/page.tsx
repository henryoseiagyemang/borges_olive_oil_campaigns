import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/authz/session";
import { ProfileForm } from "@/modules/auth";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser("/portal/profile");
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Account" title="Profile" description={`Signed in with Google as ${user.email}`} />
      <Card>
        <CardHeader>
          <CardTitle>Personal details</CardTitle>
          <CardDescription>Your name and bio appear on your public participant profile.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm defaults={{ fullName: user.profile.full_name, phone: user.profile.phone, bio: user.profile.bio }} />
        </CardContent>
      </Card>
    </div>
  );
}
