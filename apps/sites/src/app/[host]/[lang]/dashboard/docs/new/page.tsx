import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { AddDocument } from "@/components/dashboard/docs/add-document";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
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
