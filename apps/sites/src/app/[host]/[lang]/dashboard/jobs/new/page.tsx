import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { JobEditor } from "@/components/dashboard/jobs/job-editor";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function NewJob() {
  const [t, { person, subscribed }] = await Promise.all([
    getExtracted(),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return subscribed ? (
    <JobEditor />
  ) : (
    <DashboardChildPage
      back={{ href: "/dashboard/jobs", label: t("Jobs") }}
      measure="column"
      title={t("Add a job")}
    >
      <SubscribeInvite isMain isOwner={person.role === "owner"} reason="jobs" />
    </DashboardChildPage>
  );
}

async function NewJobRoom() {
  const t = await getExtracted();

  return (
    <DashboardChildPage back={{ href: "/dashboard/jobs", label: t("Jobs") }} title={t("Add a job")}>
      {null}
    </DashboardChildPage>
  );
}

export default function NewJobPage() {
  return (
    <Suspense fallback={<NewJobRoom />}>
      <NewJob />
    </Suspense>
  );
}
