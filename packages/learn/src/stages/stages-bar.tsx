"use client";

import { type GoalNumber } from "@zoonk/core/plans/goal-number-contract";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GoalRing } from "../_components/goal-ring";
import { useFormatProgressShare } from "../_utils/percent";
import { useLearnRoutes } from "../learn-context";
import { PLAN_TITLE_ID } from "../plan/plan-context";
import { LearnPageBar } from "../shell/learn-bar";
import { type GoalStanding, StandingSheet } from "./standing-sheet";

const NUMBER_CLASS =
  "text-success-text flex h-11 shrink-0 items-center gap-1.5 text-sm font-semibold tabular-nums";

function NumberContent({ progress }: { progress: GoalNumber }) {
  const t = useExtracted();
  const share = useFormatProgressShare()(progress.value);
  const { level } = progress;

  return (
    <>
      {/* On a small phone the ring gives its room to the goal's name. */}
      <GoalRing
        className={level ? "@max-[23rem]/page-bar:hidden" : "@max-[22rem]/page-bar:hidden"}
        share={progress.value}
        size="key"
      />
      <span aria-hidden="true">
        {level
          ? t({
              description:
                "Beside a language goal's name: how much of its current level is done, such as “A1 27%”.",
              message: "{level} {percent}",
              values: { level, percent: share },
            })
          : share}
      </span>
      <span className="sr-only">
        {level
          ? t({
              description:
                "Read aloud for how much of a language plan's level is done, such as “27% of A1 done”.",
              message: "{percent} of {level} done",
              values: { level, percent: share },
            })
          : t({
              description: 'How much of the plan is done. {percent} is like "3%".',
              message: "{percent} done",
              values: { percent: share },
            })}
      </span>
    </>
  );
}

/** How much of the goal is done. It opens what the number counts. */
function StagesNumber({
  levelTest,
  progress,
  standing,
}: {
  levelTest: React.ReactNode;
  progress: GoalNumber;
  standing: GoalStanding | null;
}) {
  const [open, setOpen] = useState(false);

  if (!standing) {
    return (
      <span className={NUMBER_CLASS}>
        <NumberContent progress={progress} />
      </span>
    );
  }

  return (
    <>
      <button
        aria-haspopup="dialog"
        className={`${NUMBER_CLASS} hover:bg-muted/70 held-pressed:bg-muted focus-visible:ring-ring/50 -mx-2 rounded-lg px-2 transition-colors outline-none focus-visible:ring-[3px]`}
        data-slot="stages-number"
        onClick={() => setOpen(true)}
        type="button"
      >
        <NumberContent progress={progress} />
      </button>
      <StandingSheet
        levelTest={levelTest}
        onOpenChange={setOpen}
        open={open}
        progress={progress}
        standing={standing}
      />
    </>
  );
}

/** All stages' bar: back to Learn, the goal by name and number, and what changes its plan. */
export function StagesBar({
  children,
  goalTitle,
  levelTest,
  progress = null,
  standing = null,
  under,
}: {
  children?: React.ReactNode;
  goalTitle: string;
  levelTest?: React.ReactNode;
  progress?: GoalNumber | null;
  standing?: GoalStanding | null;
  /** Stays under the bar while the stages scroll. */
  under?: React.ReactNode;
}) {
  const routes = useLearnRoutes();

  return (
    <LearnPageBar
      back={{ href: routes.today }}
      heading={
        <>
          <h1
            className="line-clamp-2 min-w-0 text-base leading-tight font-semibold tracking-tight text-balance wrap-anywhere outline-none"
            id={PLAN_TITLE_ID}
            tabIndex={-1}
          >
            {goalTitle}
          </h1>
          {progress && progress.total > 0 && (
            <StagesNumber levelTest={levelTest} progress={progress} standing={standing} />
          )}
        </>
      }
      under={under}
    >
      {children}
    </LearnPageBar>
  );
}
