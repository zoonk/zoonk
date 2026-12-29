"use client";

import { answerClaimedJobAction } from "@/lib/dashboard/claimed-job-actions";
import { type ClaimedJob } from "@zoonk/core/people/proof/contract";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRoleYears } from "@zoonk/learner-web/people/use-role-years";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { PersonAnchor } from "./person-anchor";

function ClaimedJobRow({ job, onAnswer }: { job: ClaimedJob; onAnswer: (didIt: boolean) => void }) {
  const t = useExtracted();
  const getYears = useRoleYears();
  const years = getYears(job);

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <span className="flex min-w-0 flex-1">
        <PersonAnchor
          className="flex min-w-0 items-center gap-3.5 hover:no-underline"
          username={job.username}
        >
          <PersonPhoto className="size-11" name={job.name} photo={job.photoUrl} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[0.9375rem] leading-snug font-semibold tracking-tight wrap-anywhere">
              {job.name}
            </span>
            <span className="text-muted-foreground text-compact flex flex-wrap items-baseline gap-x-2.5">
              <span className="wrap-anywhere">{job.title}</span>
              {years && <span className="font-mono text-xs tabular-nums">{years}</span>}
            </span>
          </span>
        </PersonAnchor>
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-2">
        <Button onClick={() => onAnswer(false)} variant="ghost">
          {t({
            description:
              "[pass-option] A company's answer about somebody who says they had a job there: they didn't.",
            message: "No",
          })}
        </Button>
        <Button onClick={() => onAnswer(true)} variant="outline">
          {t({
            description:
              "A company's answer about somebody who says they had a job there: they did, with that title and those years.",
            message: "Confirm",
          })}
        </Button>
      </span>
    </li>
  );
}

/** Jobs people say they had here, each answered in place. The answer is about the words shown. */
export function ClaimedJobs({ jobs }: { jobs: readonly ClaimedJob[] }) {
  const t = useExtracted();
  const [, startTransition] = useTransition();

  const [waiting, answered] = useOptimistic(jobs, (current, id: string) =>
    current.filter((job) => job.id !== id),
  );

  const answer = ({ ended, id, isCurrent, started, title }: ClaimedJob, didIt: boolean) =>
    startTransition(async () => {
      answered(id);

      const { data } = await safeAsync(() =>
        answerClaimedJobAction({ answer: { didIt, ended, isCurrent, started, title }, id }),
      );

      if (data === "changed") {
        showErrorToast(t("This changed since you opened the page. Try again."));
      } else if (data !== "done") {
        showErrorToast(t("That didn’t work. Try again."));
      }
    });

  return (
    waiting.length > 0 && (
      <PageSection className="max-w-form gap-5">
        <PageSectionTitle>
          {t({
            description: "On a company's list, over people who say they had a job there.",
            message: "Did they do this job?",
          })}
        </PageSectionTitle>
        <ul className="flex flex-col gap-5">
          {waiting.map((job) => (
            <ClaimedJobRow job={job} key={job.id} onAnswer={(didIt) => answer(job, didIt)} />
          ))}
        </ul>
      </PageSection>
    )
  );
}
