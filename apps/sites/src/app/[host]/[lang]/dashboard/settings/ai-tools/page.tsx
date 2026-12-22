import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { ConnectedTools } from "@/components/dashboard/settings/connected-tools";
import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { TeamAccess } from "@/components/dashboard/settings/team-access";
import { ToolList } from "@/components/dashboard/settings/tool-list";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { MCP_URL } from "@zoonk/auth/brand-access-contract";
import { listBrandConnections } from "@zoonk/core/brands/connections/list-connections";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function Tools() {
  const [{ connections, toolsSeeTeam }, { person, subscribed }] = await Promise.all([
    listBrandConnections().then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return (
    <>
      {connections.length > 0 && <ConnectedTools connections={connections} />}
      {subscribed ? (
        <>
          <ToolList mcpUrl={MCP_URL} />
          {toolsSeeTeam !== null && <TeamAccess allowed={toolsSeeTeam} />}
        </>
      ) : (
        <SubscribeInvite isMain isOwner={person.role === "owner"} reason="tools" />
      )}
    </>
  );
}

export default async function AIToolsPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Your AI tools")}>
      <Suspense fallback={<RowsSkeleton />}>
        <Tools />
      </Suspense>
    </SettingsPage>
  );
}
