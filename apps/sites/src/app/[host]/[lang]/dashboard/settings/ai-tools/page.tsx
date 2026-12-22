import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { ConnectedTools } from "@/components/dashboard/settings/connected-tools";
import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { TeamAccess } from "@/components/dashboard/settings/team-access";
import { ToolExample } from "@/components/dashboard/settings/tool-example";
import { getConnectionKind } from "@/components/dashboard/settings/tool-kinds";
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

  const own = connections
    .filter((connection) => connection.person.id === person.id)
    .map((connection) => getConnectionKind(connection));

  // It's about tools they have, so it waits for the first one.
  const canShare = toolsSeeTeam !== null && (connections.length > 0 || toolsSeeTeam);

  return (
    <>
      {connections.length > 0 && <ConnectedTools connections={connections} />}
      {subscribed ? (
        <>
          {connections.length === 0 && <ToolExample />}
          <ToolList connected={own} mcpUrl={MCP_URL} />
          {canShare && <TeamAccess allowed={toolsSeeTeam} />}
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
