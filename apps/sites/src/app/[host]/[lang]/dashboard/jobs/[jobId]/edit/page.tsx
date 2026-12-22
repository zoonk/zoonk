import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { JobForm } from "@/components/dashboard/jobs/job-form";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getCompanyJob } from "@zoonk/core/brands/openings/get-company-job";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/jobs/[jobId]/edit">;

async function EditJob({ params }: Pick<Props, "params">) {
  const { jobId } = await params;

  const [t, { job, subscribed }, { person }] = await Promise.all([
    getExtracted(),
    getCompanyJob({ jobId }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return (
    <DashboardChildPage
      back={{ href: `/dashboard/jobs/${job.id}`, label: job.title }}
      measure="column"
      title={t("Edit job")}
    >
      {subscribed ? (
        <JobForm job={job} />
      ) : (
        <SubscribeInvite isMain isOwner={person.role === "owner"} reason="jobs" />
      )}
    </DashboardChildPage>
  );
}

async function EditJobSkeleton() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/jobs", label: t("Jobs") }}
      measure="column"
      title={<PendingTitle />}
    >
      {null}
    </DashboardChildPage>
  );
}

export default function EditJobPage({ params }: Props) {
  return (
    <Suspense fallback={<EditJobSkeleton />}>
      <EditJob params={params} />
    </Suspense>
  );
}
