import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { JobActions } from "@/components/dashboard/jobs/job-actions";
import { JobFacts, JobSummary } from "@/components/dashboard/jobs/job-facts";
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

  const { job, page, pages, people, preparing, subscribed } = answer;

  return (
    <DashboardChildPage
      actions={subscribed && <JobActions job={job} />}
      back={{ href: "/dashboard/jobs", label: t("Jobs") }}
      subtitle={(!job.isOpen || job.place || job.team) && <JobSummary job={job} />}
      title={job.title}
    >
      <JobFacts address={company.address} job={job} />
      {preparing > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t("{count, plural, one {# person is preparing} other {# people are preparing}}", {
              count: preparing,
            })}
          </PageSectionTitle>
          {subscribed ? (
            <PeopleRows people={people} showLearning={false} />
          ) : (
            <SubscribeInvite isOwner={person.role === "owner"} />
          )}
          <ListPages
            label={t("People")}
            page={page}
            pages={subscribed ? pages : 1}
            toHref={(number) => `/dashboard/jobs/${job.id}?page=${number}`}
          />
        </PageSection>
      )}
    </DashboardChildPage>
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
