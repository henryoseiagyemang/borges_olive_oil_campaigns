"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Tables } from "@/types/database";
import { setCampaignAsset } from "../actions";
import { AssetUploader } from "./asset-uploader";

export function CampaignAssets({ campaign, canEdit }: { campaign: Tables<"campaigns">; canEdit: boolean }) {
  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle>Images</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <AssetUploader
          campaignId={campaign.id}
          currentPath={campaign.banner_path}
          label="Banner"
          hint="Wide hero image for the campaign page: 2400×800 px or larger works best."
          aspect="aspect-[3/1]"
          disabled={!canEdit}
          onSave={(path) => setCampaignAsset(campaign.id, { field: "banner_path", path })}
        />
        <AssetUploader
          campaignId={campaign.id}
          currentPath={campaign.thumbnail_path}
          label="Thumbnail"
          hint="Square card image used in lists: 800×800 px works best."
          aspect="aspect-square max-w-48"
          disabled={!canEdit}
          onSave={(path) => setCampaignAsset(campaign.id, { field: "thumbnail_path", path })}
        />
      </CardContent>
    </Card>
  );
}
