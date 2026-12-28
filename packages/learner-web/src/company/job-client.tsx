"use client";

import { type BrandOpeningView } from "@zoonk/core/brands/openings/contract";
import { Page, PageTitle } from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Fact, FactList, StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { useExtracted } from "next-intl";
import { useLearnerSite } from "../components/learn/learner-site";
import { CompanyHomeLink } from "./company-home-link";
import {
  ClosedJobNote,
  JobNote,
  JobWork,
  OpenJobsLink,
  PrepareAction,
  useStartPlan,
} from "./job-plan";

function JobFacts({ job }: { job: BrandOpeningView }) {
  const t = useExtracted();

  return (
    (job.place || job.team) && (
      <FactList>
        {job.place && (
          <Fact label={t({ description: "Over the place a job is in.", message: "Where" })}>
            {job.place}
          </Fact>
        )}
        {job.team && (
          <Fact
            label={t({
              description: "Over the team of a company that a job is in, such as “Support”.",
              message: "Team",
            })}
          >
            {job.team}
          </Fact>
        )}
      </FactList>
    )
  );
}

/** One of a company's jobs, the same on its own site and on zoonk.com: apply, or get ready for it. */
export function JobClient({
  companySlug,
  isInApp = false,
  job,
  jobsHref,
  upgradeHref,
}: {
  companySlug: string;
  /** In the app's frame, whose bar over it already leads back. */
  isInApp?: boolean;
  job: BrandOpeningView;
  /** The company's other open jobs, or null when it has none. */
  jobsHref: string | null;
  /** Where to subscribe when the company doesn't pay for this. */
  upgradeHref: string;
}) {
  const t = useExtracted();
  const { company } = useLearnerSite();
  const { busy, start, stop } = useStartPlan({ companySlug, jobSlug: job.slug });
  const isOpen = job.isOpen && stop?.kind !== "closed";

  const hasOtherJobs = stop?.kind === "closed" ? stop.hasOpenJobs : true;

  const actions = isOpen ? (
    <>
      <a
        className={buttonVariants({ className: "shrink-0", size: "lg", variant: "outline" })}
        href={job.applyUrl}
        rel="noopener"
      >
        {t({
          description: "[job] The button that opens a company's own page to apply for a job.",
          id: "applyForJob",
          message: "Apply",
        })}
      </a>
      <PrepareAction busy={busy} onPrepare={start} stop={stop} upgradeHref={upgradeHref}>
        {t({
          description: "The button on a company's job that makes a short plan to get ready for it.",
          message: "Prepare for it",
        })}
      </PrepareAction>
    </>
  ) : (
    jobsHref && hasOtherJobs && <OpenJobsLink href={jobsHref} />
  );

  const note = isOpen && (
    <JobNote companyName={company?.name ?? ""} isPaidByCompany={job.isPaidByCompany} stop={stop} />
  );

  const content = (
    <>
      <JobFacts job={job} />
      <JobWork
        asks={job.asks}
        title={t({
          description: "Over the main things someone would do in a company's job.",
          message: "What you’d do",
        })}
      />
      {!isOpen && <ClosedJobNote />}
    </>
  );

  return isInApp ? (
    <Page>
      <div className="max-w-column flex flex-col gap-8">
        <PageTitle>{job.title}</PageTitle>
        {content}
      </div>
      {actions && (
        <BottomBar note={note}>
          <BottomBarActions>{actions}</BottomBarActions>
        </BottomBar>
      )}
    </Page>
  ) : (
    <StepScreen actions={actions} mark={<CompanyHomeLink />} note={note} title={job.title}>
      {content}
    </StepScreen>
  );
}
