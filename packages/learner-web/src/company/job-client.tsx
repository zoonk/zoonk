"use client";

import { type BrandOpeningView } from "@zoonk/core/brands/openings/contract";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Fact, FactList, StepScreen } from "@zoonk/learn/company/step-screen";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useLearnerSite } from "../components/learn/learner-site";
import { Link } from "../i18n/navigation";
import { CompanyHomeLink } from "./company-home-link";
import { JobPrivacy, JobWork, PrepareAction, StopNote, useStartPlan } from "./job-plan";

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
  job,
  jobsHref,
  upgradeHref,
}: {
  companySlug: string;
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

  const otherJobs = !isOpen && jobsHref && (
    <EnterLink className="grow lg:grow-0" href={jobsHref} link={Link} size="lg">
      {t({
        description: "The button on a closed job that shows the company's other jobs.",
        message: "See open jobs",
      })}
    </EnterLink>
  );

  const actions = isOpen ? (
    <>
      <a
        className={buttonVariants({ className: "shrink-0", size: "lg", variant: "outline" })}
        href={job.applyUrl}
        rel="noopener"
      >
        {t({
          description: "The button that opens a company's own page to apply for a job.",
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
    otherJobs
  );

  return (
    <StepScreen
      actions={actions}
      mark={<CompanyHomeLink />}
      note={stop && <StopNote stop={stop} />}
      title={job.title}
    >
      <JobFacts job={job} />
      <JobWork
        asks={job.asks}
        title={t({
          description: "Over the main things someone would do in a company's job.",
          message: "What you’d do",
        })}
      />
      {isOpen ? (
        <JobPrivacy companyName={company?.name ?? ""} />
      ) : (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "In a company's job that no longer takes applications.",
            message: "This job is closed.",
          })}
        </p>
      )}
    </StepScreen>
  );
}
