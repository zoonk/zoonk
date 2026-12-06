"use client";

import { sumBlockMinutes } from "@zoonk/core/sessions/block-minutes";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { METER_PARTS_CLASS } from "@zoonk/ui/components/meter";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@zoonk/ui/components/popover";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { moveFocusWithArrows } from "../_utils/arrow-focus";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useFormatDuration } from "../_utils/time-format";
import { MockSchedule } from "../mock/mock-schedule";
import { getDayMeterParts } from "../session/day-meter-parts";
import { getSessionQueue } from "../session/session-queue-rows";
import { type DayStep } from "../session/session-types";
import { drawsDayMeter } from "./day-segments";
import { useTodayScreen } from "./today-context";
import { BlockSegment, DAY_SEGMENT_SLOT, HeldSegment } from "./today-segment-popover";
import { getDayTime, getHeldMinutes } from "./today-time";

function getBlockShare(block: DayStep): number {
  if (block.status !== "active" || block.questions === 0) {
    return 0;
  }

  return Math.min(1, block.answered / block.questions);
}

const moveBetweenSegments = moveFocusWithArrows(DAY_SEGMENT_SLOT);

export function DayProgress({ className }: { className?: string }) {
  const t = useExtracted();
  const { capped, today } = useTodayScreen();
  const { blocks, nextPosition, sessionBar } = today.session;
  const next = blocks.find((block) => block.position === nextPosition);
  const held = getHeldMinutes(today.session);

  const parts = getDayMeterParts({
    nextShare: next ? getBlockShare(next) : 0,
    rows: getSessionQueue({ blocks, nextPosition }),
  });

  const focusPosition = (parts.find((part) => part.state === "current") ?? parts[0])?.block
    .position;

  if (!drawsDayMeter({ held: held > 0, parts })) {
    return null;
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The arrow keys move between the buttons inside.
    <div
      aria-label={t({
        description:
          "[session-progress] Number of completed steps out of the total for today’s study session.",
        message:
          "{done, plural, =0 {# of {total, number} done} one {# of {total, number} done} other {# of {total, number} done}}",
        values: { done: sessionBar.completed, total: sessionBar.total },
      })}
      className={cn(METER_PARTS_CLASS, className)}
      data-slot="today-day-progress"
      onKeyDown={moveBetweenSegments}
      role="group"
    >
      {parts.map((part) => (
        <BlockSegment
          capped={capped.has(part.block.position)}
          focusable={part.block.position === focusPosition}
          key={part.id}
          part={part}
        />
      ))}
      {held > 0 && <HeldSegment minutes={held} />}
    </div>
  );
}

/** The minutes actually studied, never the plan's minutes for the blocks done. */
function useStudiedToday(): number {
  const { today } = useTodayScreen();
  return today.session.week.days.find((day) => day.isToday)?.minutes ?? 0;
}

/** At the cap, the time left counts only blocks the learner can start, never minutes they can't study. */
function useOpenMinutesLeft(): number {
  const { capped, today } = useTodayScreen();
  const { blocks, minutes } = today.session;

  const cappedMinutes = sumBlockMinutes(
    blocks.filter((block) => capped.has(block.position) && !block.extra),
  );

  return Math.max(0, minutes.left - cappedMinutes);
}

function DayTimeReadout({ className }: { className?: string }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { today } = useTodayScreen();
  const left = useOpenMinutesLeft();

  const time = getDayTime({
    day: { ...today.session, minutes: { ...today.session.minutes, left } },
    studied: useStudiedToday(),
  });

  if (!time) {
    return null;
  }

  return (
    <BigQuantity className={className}>
      {time.kind === "studied"
        ? t("{time} studied", { time: formatDuration(time.minutes) })
        : t({
            description:
              "The study time left today, such as “25 min left”: {time} is always a duration, drawn large wherever your language puts it.",
            message: "{time} left",
            values: { time: formatDuration(time.minutes) },
          })}
    </BigQuantity>
  );
}

/**
 * A day that keeps time for a mock exam is shorter than the learner's time a day, so its time opens
 * why.
 */
export function DayTime({ className }: { className?: string }) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const { today } = useTodayScreen();
  const { mockFunding, session } = today;

  if (!mockFunding || session.state === "done" || session.state === "rest") {
    return <DayTimeReadout className={className} />;
  }

  return (
    <Popover>
      <PopoverTrigger
        className="decoration-faint held-pressed:decoration-foreground hit-area focus-visible:ring-ring/50 relative rounded-sm underline decoration-dotted decoration-1 underline-offset-4 outline-none focus-visible:ring-[3px]"
        data-slot="today-shorter-day"
      >
        <DayTimeReadout className={className} />
      </PopoverTrigger>

      <PopoverContent align="end" className="w-64 gap-2">
        <PopoverHeader>
          <PopoverTitle>{t("A shorter day")}</PopoverTitle>
          <PopoverDescription>
            {t("Your plan keeps time for the mock exam on {date}.", {
              date: formatDate(mockFunding.mockDate),
            })}
          </PopoverDescription>
        </PopoverHeader>
        {mockFunding.planItemId && <MockSchedule planItemId={mockFunding.planItemId} />}
      </PopoverContent>
    </Popover>
  );
}
