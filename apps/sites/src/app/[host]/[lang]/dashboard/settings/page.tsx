import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { SettingsList } from "@/components/dashboard/settings/settings-list";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getTeam } from "@zoonk/core/brands/team/invitations";
import { readyOrMissing } from "@zoonk/dashboard/page/dashboard-answer";
import { RowsSkeleton } from "@zoonk/dashboard/page/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function Settings() {
  const [{ company, person }, team] = await Promise.all([
    getBrandDashboard().then(readyOrMissing),
    getTeam().then(readyOrMissing),
  ]);

  return (
    <SettingsList
      address={company.address}
      canManage={person.role !== "member"}
      isOwner={person.role === "owner"}
      languages={company.languages.length}
      members={team.members.length}
    />
  );
}

export default async function SettingsHome() {
  const t = await getExtracted();

  return (
    <DashboardRootPage measure="column" title={t("Settings")}>
      <Suspense fallback={<RowsSkeleton />}>
        <Settings />
      </Suspense>
    </DashboardRootPage>
  );
}
