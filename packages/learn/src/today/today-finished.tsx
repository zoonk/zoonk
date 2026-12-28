"use client";

import { type GoalNext } from "@zoonk/core/stops/goal-next-contract";
import { PartyPopperIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Stage } from "../_components/stage";
import { StopRow, StopRows } from "../_components/stop-row";
import { usePathStageName } from "../journey/path-stage-row";
import { getNextStops } from "../session/set-stops";
import { NextLevelScreen } from "../session/story/story-next-level";
import { useTodayScreen } from "./today-context";
import { TodayHeading } from "./today-heading";
import { TodayStatusLine, TodayStatusSentence } from "./today-status-line";

type FinishedNext = Extract<GoalNext, { status: "finished" }>;

/** The day's mistakes, a lesson the learner asked to go over again, then the fights still to win. */
function StopsLeft({ next }: { next: FinishedNext }) {
  const { actions } = useTodayScreen();
  const stageName = usePathStageName();
  // A fight that was lost or put off is as free to start as the rest.
  const stops = getNextStops(next).map((stop) =>
    stop.status === "skipped" ? { ...stop, status: "todo" as const } : stop,
  );

  return (
    stops.length > 0 && (
      <StopRows className="mt-7">
        {stops.map((stop) => (
          <StopRow
            detail={stop.stage ? stageName(stop.stage) : undefined}
            key={stop.key}
            open={actions.open(stop)}
            stop={stop}
          />
        ))}
      </StopRows>
    )
  );
}

/** A finished goal's Today: under its title, the way on as the story of its last stop offered it. */
export function TodayFinished({ next }: { next: FinishedNext }) {
  const t = useExtracted();
  const { actions } = useTodayScreen();
  const { offer } = next;

  if (!offer || (offer.kind === "related" && offer.courses.length === 0)) {
    return (
      <>
        <TodayHeading />
        <div className="mt-5">
          <TodayStatusLine icon={<PartyPopperIcon />}>
            <TodayStatusSentence>{t("You finished your plan.")}</TodayStatusSentence>
          </TodayStatusLine>
        </div>
        <StopsLeft next={next} />
      </>
    );
  }

  return (
    <>
      <TodayHeading />
      <Stage
        align="start"
        className="mx-0 max-w-none grid-rows-[0_auto_auto_auto_auto_1fr] overflow-visible px-0 pb-0"
        data-slot="today-finished"
      >
        <NextLevelScreen courseHref={actions.courseHref} offer={offer} titleLevel="h2" />
      </Stage>
      <StopsLeft next={next} />
    </>
  );
}
