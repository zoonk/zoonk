import { JobsPageSettings } from "@/components/dashboard/jobs/jobs-page-settings";
import { listCompanyJobs } from "@zoonk/core/brands/openings/list-company-jobs";
import { DashboardChildPage } from "@zoonk/dashboard/page/child-page";
import { readyOrMissing } from "@zoonk/dashboard/page/dashboard-answer";
import { SubscribeInvite } from "@zoonk/dashboard/page/subscribe-invite";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

async function JobsPageAddress() {
  const { domain, jobsPage, role, subscribed } = readyOrMissing(await listCompanyJobs());

  if (role === "member" || !domain) {
    notFound();
  }

  return subscribed ? (
    <JobsPageSettings domain={domain} jobsPage={jobsPage} />
  ) : (
    <SubscribeInvite isMain isOwner={role === "owner"} reason="jobs" />
  );
}

export default async function JobsPageAddressPage() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/jobs", label: t("Jobs") }}
      measure="column"
      title={t("Your jobs page")}
    >
      <Suspense fallback={null}>
        <JobsPageAddress />
      </Suspense>
    </DashboardChildPage>
  );
}
