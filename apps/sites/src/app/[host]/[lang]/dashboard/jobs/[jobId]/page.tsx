import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { JobActions } from "@/components/dashboard/jobs/job-actions";
import { JobEditor } from "@/components/dashboard/jobs/job-editor";
import { ListPages } from "@/components/dashboard/list-pages";
import { PeopleRows } from "@/components/dashboard/people-list";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing, toPageNumber } from "@/lib/dashboard-answer";
import { getCompanyJob } from "@zoonk/core/brands/openings/get-company-job";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/jobs/[jobId]">;

async function Job({ params, searchParams }: Props) {
  const [{ jobId }, query] = await Promise.all([params, searchParams]);

  const [t, answer, { company, person }] = await Promise.all([
    getExtracted(),
    getCompanyJob({ jobId, page: toPageNumber(query.page) }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const { courses, job, page, pages, people, preparing, subscribed } = answer;
  const isOwner = person.role === "owner";

  if (!subscribed) {
    return (
      <DashboardChildPage
        back={{ href: "/dashboard/jobs", label: t("Jobs") }}
        measure="column"
        title={job.title}
      >
        <SubscribeInvite isMain isOwner={isOwner} reason="jobs" />
      </DashboardChildPage>
    );
  }

  return (
    <JobEditor
      actions={<JobActions address={company.address} job={job} />}
      courses={courses}
      job={job}
    >
      {preparing > 0 && (
        <PageSection className="gap-4 lg:pt-2.5">
          <PageSectionTitle>{t("People preparing")}</PageSectionTitle>
          <PeopleRows people={people} showLearning={false} />
          <ListPages
            label={t("People")}
            page={page}
            pages={pages}
            toHref={(number) => `/dashboard/jobs/${job.id}?page=${number}`}
          />
        </PageSection>
      )}
    </JobEditor>
  );
}

async function JobSkeleton() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/jobs", label: t("Jobs") }}
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </DashboardChildPage>
  );
}

export default function JobPage(props: Props) {
  return (
    <Suspense fallback={<JobSkeleton />}>
      <Job {...props} />
    </Suspense>
  );
}
