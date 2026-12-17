"use client";

import { type GoalNext, type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { CHIP_CLASS } from "../_components/chip";
import { PageSectionHeader, PageSectionTitle } from "../_components/page";
import { ReturningRow } from "../_components/returning-row";
import { FollowingSetRow, type StopOpen, StopRow, StopRows } from "../_components/stop-row";
import { type GoalNextStudy, canStartStop, getSetRows, getUpNext } from "../session/set-stops";
import { useTodayScreen } from "./today-context";

const SET_TITLE_ID = "today-set-title";

function useStopOpen() {
  const { actions } = useTodayScreen();

  return (stop: GoalStop): StopOpen | undefined => {
    if (stop.kind === "lesson" && stop.status === "done" && stop.lessonId) {
      return { href: actions.lessonAgainHref(stop.lessonId), lessonWritten: true, prefetch: false };
    }

    return canStartStop(stop) ? actions.open(stop) : undefined;
  };
}

function TodayStop({ stop }: { stop: GoalStop }) {
  const { today } = useTodayScreen();
  const stopOpen = useStopOpen();

  const mission = today.missions.some(
    (entry) =>
      entry.status === "todo" &&
      entry.opens?.kind === "stop" &&
      entry.opens.goalId === today.goal.id &&
      entry.opens.stopKey === stop.key,
  );

  return (
    <StopRow
      current={getUpNext(today.next)?.key === stop.key ? "tile" : undefined}
      mission={mission}
      open={stopOpen(stop)}
      stop={stop}
    />
  );
}

/** A mock the learner dated, over the block: it isn't part of it, so it sits above the block's name. */
export function TodayDatedMock({
  className,
  mock,
}: {
  className?: string;
  mock: NonNullable<GoalNext["datedMock"]>;
}) {
  return (
    <StopRows className={className}>
      <TodayStop stop={mock} />
    </StopRows>
  );
}

function SetTitle({ block: { subject, title } }: Pick<GoalNextStudy, "block">) {
  return (
    title && (
      <PageSectionHeader className="mb-3">
        <PageSectionTitle id={SET_TITLE_ID}>{title}</PageSectionTitle>
        {subject && <span className={cn(CHIP_CLASS, "max-w-full")}>{subject}</span>}
      </PageSectionHeader>
    )
  );
}

/**
 * What the learner studies now: the block by the name of what it teaches, and its stops with the
 * next one as the tile. A long task is the tile alone. A lesson that came back is offered over the
 * block, outside it.
 */
export function TodaySet({ className, next }: { className?: string; next: GoalNextStudy }) {
  const { actions } = useTodayScreen();
  const { block, following, returning } = next;

  return (
    <div className={cn("flex min-w-0 flex-col gap-4", className)}>
      {returning && <ReturningRow open={actions.open(returning)} stop={returning} />}

      <section
        aria-labelledby={block.title ? SET_TITLE_ID : undefined}
        className="flex min-w-0 flex-col"
        data-slot="today-set"
      >
        <SetTitle block={block} />
        <StopRows>
          {getSetRows(next).map((stop) => (
            <TodayStop key={stop.key} stop={stop} />
          ))}
          {following && block.kind === "lessons" && <FollowingSetRow following={following} />}
        </StopRows>
      </section>
    </div>
  );
}
