"use client";

import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { PageSectionTitle } from "../_components/page";
import { SetMeter } from "../_components/set-meter";
import { FollowingSetRow, type StopOpen, StopRow, StopRows } from "../_components/stop-row";
import { type GoalNextSet, canStartStop, getSetRows } from "../session/set-stops";
import { type TodayActions, useTodayScreen } from "./today-context";

const SET_TITLE_ID = "today-set-title";

function getStopOpen({
  actions,
  next,
  stop,
}: {
  actions: TodayActions;
  next: GoalNextSet;
  stop: GoalStop;
}): StopOpen | undefined {
  if (stop.kind === "lesson" && stop.status === "done" && stop.lessonId) {
    return { href: actions.lessonAgainHref(stop.lessonId), lessonWritten: true, prefetch: false };
  }

  if (!canStartStop({ set: next.set, stop }) || (stop.hold && stop.key !== next.nextKey)) {
    return;
  }

  return actions.open({ setId: next.set.id, stop });
}

function TodayStop({ next, stop }: { next: GoalNextSet; stop: GoalStop }) {
  const { actions, today } = useTodayScreen();

  const mission = today.missions.some(
    (entry) =>
      entry.status === "todo" &&
      entry.opens?.kind === "stop" &&
      entry.opens.goalId === today.goal.id &&
      entry.opens.setId === next.set.id &&
      entry.opens.stopKey === stop.key,
  );

  return (
    <StopRow
      current={stop.key === next.nextKey ? "tile" : undefined}
      locked={stop.hold !== null}
      mission={mission}
      open={getStopOpen({ actions, next, stop })}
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
          <SetMeter className="mt-1.5 mb-2 sm:mt-2.5 sm:mb-3" next={next} />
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
