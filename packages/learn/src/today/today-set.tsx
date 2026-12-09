"use client";

import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { PageSectionTitle } from "../_components/page";
import { SetMeter } from "../_components/set-meter";
import { FollowingSetRow, StopRow, StopRows } from "../_components/stop-row";
import { type GoalNextSet, canStartStop, getSetRows } from "../session/set-stops";
import { getLessonHold } from "./today-cap";
import { useTodayScreen } from "./today-context";

const SET_TITLE_ID = "today-set-title";

function TodayStop({ next, stop }: { next: GoalNextSet; stop: GoalStop }) {
  const { actions, today } = useTodayScreen();
  const isNext = stop.key === next.nextKey;
  const locked = getLessonHold({ allowance: today.allowance, stop }) !== null;
  const opens = canStartStop({ set: next.set, stop }) && (isNext || !locked);

  return (
    <StopRow
      current={isNext ? "tile" : undefined}
      locked={locked}
      open={opens ? actions.open(stop) : undefined}
      stop={stop}
    />
  );
}

/**
 * What the learner studies now: the set by the name of what it teaches, its meter, and its stops
 * with the next one as the tile. A long task is the tile alone, with no name or meter over it.
 */
export function TodaySet({ className, next }: { className?: string; next: GoalNextSet }) {
  const { title } = next.set;

  return (
    <section
      aria-labelledby={title ? SET_TITLE_ID : undefined}
      className={cn("flex min-w-0 flex-col", className)}
      data-slot="today-set"
    >
      {title && (
        <>
          <PageSectionTitle id={SET_TITLE_ID}>{title}</PageSectionTitle>
          <SetMeter className="mt-2.5 mb-3" next={next} />
        </>
      )}

      <StopRows>
        {getSetRows(next).map((stop) => (
          <TodayStop key={stop.key} next={next} stop={stop} />
        ))}
        {next.following && <FollowingSetRow following={next.following} />}
      </StopRows>
    </section>
  );
}
