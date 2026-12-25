import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { JobRows } from "@/components/dashboard/jobs/job-rows";
import { JobsOptions } from "@/components/dashboard/jobs/jobs-options";
import { NoJobs } from "@/components/dashboard/jobs/no-jobs";
import { ListPages } from "@/components/dashboard/list-pages";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing, toPageNumber } from "@/lib/dashboard-answer";
import { listCompanyJobs } from "@zoonk/core/brands/openings/list-company-jobs";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/jobs">;

async function readJobs({ searchParams }: Pick<Props, "searchParams">) {
  const { page } = await searchParams;
  return readyOrMissing(await listCompanyJobs({ page: toPageNumber(page) }));
}

async function Jobs({ searchParams }: Pick<Props, "searchParams">) {
  const [t, answer] = await Promise.all([getExtracted(), readJobs({ searchParams })]);
  const { domain, jobs, jobsPage, page, pages, paysJobPrep, role, subscribed } = answer;
  const isEmpty = jobs.length === 0 && page === 1;

  if (!subscribed) {
    return (
      <>
        <SubscribeInvite isMain isOwner={role === "owner"} reason="jobs" />
        <JobRows jobs={jobs} />
      </>
    );
  }

  if (isEmpty && !jobsPage) {
    return <NoJobs domain={domain} role={role} />;
  }

  return (
    <>
      {!isEmpty && <JobRows jobs={jobs} />}
      <ListPages
        label={t("Jobs")}
        page={page}
        pages={pages}
        toHref={(number) => `/dashboard/jobs?page=${number}`}
      />
      {role !== "member" && (
        <JobsOptions
          domain={domain}
          isOwner={role === "owner"}
          jobsPage={jobsPage}
          paysJobPrep={paysJobPrep}
        />
      )}
      {(jobsPage?.state === "reading" || jobsPage?.state === "arriving") && (
        <RefreshUntilReady again={t("Check again")} />
      )}
    </>
  );
}

/** An empty list has its own way to add the first one. */
async function AddAction({ searchParams }: Pick<Props, "searchParams">) {
  const [t, { jobs, jobsPage, subscribed }] = await Promise.all([
    getExtracted(),
    readJobs({ searchParams }),
  ]);

  return subscribed && (jobs.length > 0 || jobsPage) ? (
    <LearnLink className={buttonVariants({ variant: "outline" })} href="/dashboard/jobs/new">
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t({ description: "Adds a job to a company's jobs.", message: "Add" })}
    </LearnLink>
  ) : null;
}

export default async function JobsPage({ searchParams }: Props) {
  const t = await getExtracted();
  const title = t("Jobs");

  return (
    <Suspense
      fallback={
        <DashboardRootPage title={title}>
          <RowsSkeleton />
        </DashboardRootPage>
      }
    >
      <DashboardRootPage action={<AddAction searchParams={searchParams} />} title={title}>
        <Jobs searchParams={searchParams} />
      </DashboardRootPage>
    </Suspense>
  );
}
