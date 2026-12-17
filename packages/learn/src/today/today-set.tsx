"use client";

import { type GoalNext } from "@zoonk/core/sets/set-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { PageSectionTitle } from "../_components/page";
import { SetMeter } from "../_components/set-meter";
import { FollowingSetRow, type StopOpen, StopRow, StopRows } from "../_components/stop-row";
import {
  type GoalNextSet,
  type ShownStop,
  canStartStop,
  getSetRows,
  getUpNext,
} from "../session/set-stops";
import { type TodayActions, useTodayScreen } from "./today-context";

const SET_TITLE_ID = "today-set-title";

function getStopOpen({
  actions,
  isNext,
  next,
  shown,
}: {
  actions: TodayActions;
  isNext: boolean;
  next: GoalNext;
  shown: ShownStop;
}): StopOpen | undefined {
  const { stop } = shown;

  if (stop.kind === "lesson" && stop.status === "done" && stop.lessonId) {
    return { href: actions.lessonAgainHref(stop.lessonId), lessonWritten: true, prefetch: false };
  }

  if (!canStartStop({ next, stop }) || (stop.hold && !isNext)) {
    return;
  }

  return actions.open(shown);
}

function TodayStop({ setId, stop }: ShownStop) {
  const { actions, today } = useTodayScreen();
  const { next } = today;
  const isNext = getUpNext(next)?.stop.key === stop.key;

  const mission = today.missions.some(
    (entry) =>
      entry.status === "todo" &&
      entry.opens?.kind === "stop" &&
      entry.opens.goalId === today.goal.id &&
      entry.opens.setId === setId &&
      entry.opens.stopKey === stop.key,
  );

  return (
    <StopRow
      current={isNext ? "tile" : undefined}
      locked={stop.hold !== null}
      mission={mission}
      open={getStopOpen({ actions, isNext, next, shown: { setId, stop } })}
      stop={stop}
    />
  );
}

/** A mock the learner dated, over the set: it isn't part of it, so it sits above the set's name. */
export function TodayDatedMock({
  className,
  mock,
}: {
  className?: string;
  mock: NonNullable<GoalNext["datedMock"]>;
}) {
  return (
    <StopRows className={className}>
      <TodayStop setId={mock.turnId} stop={mock} />
    </StopRows>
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
          <TodayStop key={stop.key} setId={next.set.id} stop={stop} />
        ))}
        {next.following && <FollowingSetRow following={next.following} />}
      </StopRows>
    </section>
  );
}
