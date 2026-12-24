import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { AddSource } from "@/components/dashboard/sources/add-source";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function NewSource() {
  const { person, subscribed } = readyOrMissing(await getBrandDashboard());
  return <AddSource isOwner={person.role === "owner"} subscribed={subscribed} />;
}

export default async function NewSourcePage() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/sources", label: t({ id: "companySources", message: "Sources" }) }}
      measure="column"
      title={t("Add a source")}
    >
      <Suspense fallback={null}>
        <NewSource />
      </Suspense>
    </DashboardChildPage>
  );
}
