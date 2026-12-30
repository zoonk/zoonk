"use client";

import { type GoalNumber } from "@zoonk/core/plans/goal-number-contract";
import { useState } from "react";
import { GoalPercent } from "../_components/goal-percent";
import { useLearnRoutes } from "../learn-context";
import { PLAN_TITLE_ID } from "../plan/plan-context";
import { LearnPageBar } from "../shell/learn-bar";
import { type GoalStanding, StandingSheet } from "./standing-sheet";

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

  const percent = (
    <GoalPercent
      className="text-sm"
      progress={progress}
      // On a small phone the ring gives its room to the goal's name.
      ringClassName={
        progress.level ? "@max-[23rem]/page-bar:hidden" : "@max-[22rem]/page-bar:hidden"
      }
    />
  );

  if (!standing) {
    return percent;
  }

  return (
    <>
      <button
        aria-haspopup="dialog"
        className="hover:bg-muted/70 held-pressed:bg-muted focus-visible:ring-ring/50 -mx-2 flex h-11 shrink-0 items-center rounded-lg px-2 transition-colors outline-none focus-visible:ring-[3px]"
        data-slot="stages-number"
        onClick={() => setOpen(true)}
        type="button"
      >
        {percent}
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
      back={{ href: routes.learn }}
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
