import { StatsLayout } from "@client/components/layouts/StatsLayout";
import { Avatar } from "@client/components/ui/Avatar";
import { Button } from "@client/components/ui/primitives/button";
import { Card } from "@client/components/ui/primitives/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@client/components/ui/primitives/select";
import {
  type AdminUser,
  meQueryOptions,
  useAdminSettings,
  useAdminUsers,
  useSaveAdminSettings,
  useSetRoleOverride,
} from "@client/hooks/queries";
import { isOneOf } from "@client/lib/utils";
import { ROLES, type Role } from "@shared/schemas";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";

// Sentinel value for "clear the override" (Select cannot hold an empty string).
const NO_OVERRIDE = "__none__";

export const Route = createFileRoute("/_authed/admin")({
  // The _authed parent guard has already ensured this query, so this is a cache read.
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions);
    if (me.role !== "lead_mentor") {
      throw redirect({ to: "/reactions/emojis" });
    }
  },
  head: () => ({
    meta: [{ title: "Admin | Catalyst" }],
  }),
  component: AdminPage,
});

function AdminPage() {
  return (
    <StatsLayout title="Admin">
      <div className="flex flex-col gap-6">
        <SettingsForm />
        <UsersTable />
      </div>
    </StatsLayout>
  );
}

function UsersTable() {
  const { data: users, isPending, error } = useAdminUsers();
  const setRoleOverride = useSetRoleOverride();

  if (isPending) {
    return <p className="text-muted-foreground text-center">Loading...</p>;
  }
  if (error) {
    return <p className="text-danger text-center">{error.message}</p>;
  }
  if (!users?.length) {
    return <p className="text-muted-foreground text-center">No users yet</p>;
  }

  return (
    <Card className="p-4">
      <h2 className="mb-4 text-lg font-bold">Users</h2>
      <div className="flex flex-col gap-2">
        {users.map((user) => (
          <UserRow
            key={user.userId}
            user={user}
            onChange={(roleOverride) =>
              setRoleOverride.mutate({ userId: user.userId, roleOverride })
            }
          />
        ))}
      </div>
    </Card>
  );
}

function UserRow({
  user,
  onChange,
}: {
  user: AdminUser;
  onChange: (roleOverride: Role | null) => void;
}) {
  const value = user.roleOverride ?? NO_OVERRIDE;

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <Avatar url={user.avatarUrl} name={user.displayName} />
        <div className="min-w-0">
          <p className="font-base truncate text-sm">{user.displayName}</p>
          <p className="text-muted-foreground truncate text-xs">{user.email}</p>
        </div>
      </div>
      <Select
        value={value}
        onValueChange={(next) => {
          if (next === NO_OVERRIDE) {
            onChange(null);
          } else if (isOneOf(ROLES, next)) {
            onChange(next);
          }
        }}
      >
        <SelectTrigger className="w-44 shrink-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_OVERRIDE}>Default ({user.slackRole ?? "student"})</SelectItem>
          {ROLES.map((role) => (
            <SelectItem key={role} value={role}>
              {role}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function SettingsForm() {
  const { data: settings, isPending, error } = useAdminSettings();
  const saveSettings = useSaveAdminSettings();

  if (isPending) {
    return <p className="text-muted-foreground text-center">Loading...</p>;
  }
  if (error) {
    return <p className="text-danger text-center">{error.message}</p>;
  }

  // Re-key so a background refetch (e.g. another admin saved) reseeds the form.
  return (
    <SettingsFields
      key={JSON.stringify(settings)}
      settings={settings}
      onSave={saveSettings.mutate}
    />
  );
}

type SettingsValues = {
  mentorsChannelId: string | null;
  parentsChannelId: string | null;
  leadStudentsChannelId: string | null;
};

function SettingsFields({
  settings,
  onSave,
}: {
  settings: SettingsValues;
  onSave: (values: SettingsValues) => void;
}) {
  const [mentorsChannelId, setMentorsChannelId] = useState(settings.mentorsChannelId ?? "");
  const [parentsChannelId, setParentsChannelId] = useState(settings.parentsChannelId ?? "");
  const [leadStudentsChannelId, setLeadStudentsChannelId] = useState(
    settings.leadStudentsChannelId ?? "",
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSave({
      mentorsChannelId: mentorsChannelId.trim() || null,
      parentsChannelId: parentsChannelId.trim() || null,
      leadStudentsChannelId: leadStudentsChannelId.trim() || null,
    });
  }

  return (
    <Card className="p-4">
      <h2 className="mb-4 text-lg font-bold">Channel Settings</h2>
      <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
        <ChannelField
          label="Mentors channel ID"
          value={mentorsChannelId}
          onChange={setMentorsChannelId}
        />
        <ChannelField
          label="Parents channel ID"
          value={parentsChannelId}
          onChange={setParentsChannelId}
        />
        <ChannelField
          label="Lead students channel ID"
          value={leadStudentsChannelId}
          onChange={setLeadStudentsChannelId}
        />
        <Button type="submit" className="self-start">
          Save
        </Button>
      </form>
    </Card>
  );
}

function ChannelField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="font-base flex flex-col gap-1 text-sm">
      {label}
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-base border-border bg-main font-base text-main-foreground focus-visible:ring-info focus-visible:ring-offset-surface h-10 w-full border-[length:var(--edge-width)] px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden"
      />
    </label>
  );
}
