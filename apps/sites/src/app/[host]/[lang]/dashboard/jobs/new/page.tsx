import { JobForm } from "@/components/dashboard/jobs/job-form";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { DashboardChildPage } from "@zoonk/dashboard/page/child-page";
import { readyOrMissing } from "@zoonk/dashboard/page/dashboard-answer";
import { SubscribeInvite } from "@zoonk/dashboard/page/subscribe-invite";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function NewJob() {
  const { person, subscribed } = readyOrMissing(await getBrandDashboard());

  return subscribed ? (
    <JobForm />
  ) : (
    <SubscribeInvite isMain isOwner={person.role === "owner"} reason="jobs" />
  );
}

export default async function NewJobPage() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/jobs", label: t("Jobs") }}
      measure="column"
      title={t("Add a job")}
    >
      <Suspense fallback={null}>
        <NewJob />
      </Suspense>
    </DashboardChildPage>
  );
}
