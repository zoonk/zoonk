import { AddDocument } from "@/components/dashboard/docs/add-document";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { DashboardChildPage } from "@zoonk/dashboard/page/child-page";
import { readyOrMissing } from "@zoonk/dashboard/page/dashboard-answer";
import { SubscribeInvite } from "@zoonk/dashboard/page/subscribe-invite";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function NewDocument() {
  const { person, subscribed } = readyOrMissing(await getBrandDashboard());

  return subscribed ? (
    <AddDocument />
  ) : (
    <SubscribeInvite isMain isOwner={person.role === "owner"} reason="docs" />
  );
}

export default async function NewDocumentPage() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/docs", label: t("Documents") }}
      measure="column"
      title={t("Add a document")}
    >
      <Suspense fallback={null}>
        <NewDocument />
      </Suspense>
    </DashboardChildPage>
  );
}
