import { InviteForm } from "@/components/dashboard/settings/invite-form";
import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { TeamList } from "@/components/dashboard/settings/team-list";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getTeam } from "@zoonk/core/brands/team/invitations";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function Team() {
  const { canChange, invitations, members } = readyOrMissing(await getTeam());

  return (
    <>
      <TeamList canChange={canChange} invitations={invitations} members={members} />
      {canChange && <InviteForm />}
    </>
  );
}

export default async function TeamPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Team")}>
      <Suspense fallback={<RowsSkeleton lead />}>
        <Team />
      </Suspense>
    </SettingsPage>
  );
}
