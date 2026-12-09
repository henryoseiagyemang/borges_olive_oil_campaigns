"use client";

import { useTransition } from "react";
import { UserMinus } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  applyServerErrors,
  FormRootError,
  SelectField,
  SwitchField,
  TextField,
} from "@/components/shared/form-fields";
import { assignStaff, removeStaff, updateStaff } from "../actions";
import { staffSchema, type StaffForm } from "../schemas";

type StaffMember = {
  user_id: string;
  full_name: string;
  email: string;
  role: "campaign_admin" | "moderator";
  permissions: unknown;
};

export function StaffManager({
  campaignId,
  staff,
  canManage,
}: {
  campaignId: string;
  staff: StaffMember[];
  canManage: boolean;
}) {
  const [pending, start] = useTransition();
  const form = useForm<StaffForm>({
    resolver: zodResolver(staffSchema),
    defaultValues: { email: "", role: "moderator", canEditVoting: false },
  });
  const role = useWatch({ control: form.control, name: "role" });

  const onSubmit = form.handleSubmit(async (v) => {
    const result = await assignStaff(campaignId, v);
    if (!result.ok) return applyServerErrors(form, result);
    toast.success(`${v.email} added`);
    form.reset({ email: "", role: v.role, canEditVoting: false });
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader>
          <CardTitle>Campaign staff</CardTitle>
          <CardDescription>Super administrators have access to every campaign and aren&apos;t listed here.</CardDescription>
        </CardHeader>
        <CardContent>
          {staff.length === 0 ? (
            <p className="text-sm text-muted-foreground">No staff assigned yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  {canManage && <TableHead className="w-12" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {staff.map((s) => {
                  const canVote = (s.permissions as { can_edit_voting?: boolean } | null)?.can_edit_voting;
                  return (
                    <TableRow key={s.user_id}>
                      <TableCell>
                        <p className="font-medium">{s.full_name}</p>
                        <p className="text-xs text-muted-foreground">{s.email}</p>
                      </TableCell>
                      <TableCell>
                        {canManage ? (
                          <StaffRoleEditor campaignId={campaignId} member={s} canEditVoting={Boolean(canVote)} />
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            <StatusBadge tone={s.role === "campaign_admin" ? "brand" : "info"}>
                              {s.role === "campaign_admin" ? "Campaign admin" : "Moderator"}
                            </StatusBadge>
                            {canVote && <StatusBadge tone="neutral">Can edit voting</StatusBadge>}
                          </div>
                        )}
                      </TableCell>
                      {canManage && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${s.full_name}`}
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await removeStaff(campaignId, s.user_id);
                                if (!r.ok) toast.error(r.error.message);
                                else toast.success(`${s.full_name} removed`);
                              })
                            }
                          >
                            <UserMinus />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle>Add staff</CardTitle>
            <CardDescription>The person must have signed in once with Google.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} noValidate>
              <FieldGroup>
                <FormRootError message={form.formState.errors.root?.message} />
                <TextField form={form} name="email" label="Google email" type="email" />
                <SelectField
                  form={form}
                  name="role"
                  label="Role"
                  options={[
                    { value: "moderator", label: "Moderator: reviews submissions" },
                    { value: "campaign_admin", label: "Campaign admin: manages the campaign" },
                  ]}
                />
                {role === "moderator" && (
                  <SwitchField form={form} name="canEditVoting" label="Can change voting settings" />
                )}
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting && <Spinner />}
                  Add to campaign
                </Button>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const selectClass =
  "h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30";

/** Inline role + permission editor; each change saves immediately (audited, and the person is notified). */
function StaffRoleEditor({
  campaignId,
  member,
  canEditVoting,
}: {
  campaignId: string;
  member: StaffMember;
  canEditVoting: boolean;
}) {
  const [pending, start] = useTransition();
  const save = (role: StaffMember["role"], voting: boolean) =>
    start(async () => {
      const r = await updateStaff(campaignId, member.user_id, { role, canEditVoting: voting });
      if (!r.ok) toast.error(r.error.message);
      else toast.success(`${member.full_name}'s role updated`);
    });
  const switchId = `voting-${member.user_id}`;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <select
        aria-label={`Role for ${member.full_name}`}
        className={selectClass}
        value={member.role}
        disabled={pending}
        onChange={(e) => save(e.target.value as StaffMember["role"], false)}
      >
        <option value="moderator">Moderator</option>
        <option value="campaign_admin">Campaign admin</option>
      </select>
      {member.role === "moderator" && (
        <label htmlFor={switchId} className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch id={switchId} checked={canEditVoting} disabled={pending} onCheckedChange={(v) => save("moderator", v)} />
          Can edit voting
        </label>
      )}
      {pending && <Spinner />}
    </div>
  );
}
