import type { Metadata } from "next";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/authz/session";
import { ProfileForm } from "@/modules/auth";
import { AvatarUploader } from "@/modules/participants/components/avatar-uploader";
import { getMyParticipant } from "@/modules/participants/server/queries";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser("/portal/profile");
  const participant = await getMyParticipant();
  return (
    <div className="space-y-8">
      <PageHeader
        meta={participant ? <StatusBadge tone="brand"><span className="font-mono">{participant.participant_number}</span></StatusBadge> : undefined}
        title="Profile"
        description={`Signed in with Google as ${user.email}`}
      />
      <Card>
        <CardHeader>
          <CardTitle>Profile picture</CardTitle>
          <CardDescription>Shown next to your entries and on the leaderboards.</CardDescription>
        </CardHeader>
        <CardContent>
          <AvatarUploader userId={user.id} name={user.profile.full_name} currentPath={user.profile.avatar_path} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Personal details</CardTitle>
          <CardDescription>Your name and bio appear on your public participant profile; your phone stays private.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm defaults={{ fullName: user.profile.full_name, phone: user.profile.phone, bio: user.profile.bio }} />
        </CardContent>
      </Card>
    </div>
  );
}
