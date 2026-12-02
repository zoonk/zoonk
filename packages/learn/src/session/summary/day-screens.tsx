"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { ArrowUpIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { Readout } from "../../_components/finish-readout";
import {
  StageKicker,
  StageLabel,
  StageObject,
  StageReadouts,
  StageTitle,
} from "../../_components/stage";
import { StageGoal, StageWeek } from "../../_components/stage-objects";
import { BrainPowerCount } from "../../_components/stage-readouts";
import { StopsLine } from "../../_components/stops-line";
import { useFormatDuration } from "../../_utils/time-format";
import { ReminderRow, type useReminderClaim } from "../../reminders/reminder-offer";
import { useSessionSummary } from "./summary-context";

export type DayScreen = "dayDone" | "dayGoal" | "dayTomorrow";

const PERCENT = 100;

/** The goal's own number, when today moved it up and both ends can be compared. */
export function useGoalRise(): {
  before: number;
  gained: number;
  points: number;
  title: string;
} | null {
  const t = useExtracted();
  const { goalKind, summary } = useSessionSummary();

  if (goalKind === "language") {
    return null;
  }

  const forExam = goalKind === "exam";
  const { after, before } = forExam ? summary.preparation : summary.progress;

  if (after === null || before === null) {
    return null;
  }

  const points = Math.round(after * PERCENT) - Math.round(before * PERCENT);

  if (points <= 0) {
    return null;
  }

  return {
    before,
    gained: after - before,
    points,
    title: forExam ? t("Preparation") : t("Progress"),
  };
}

export function DayReadouts({ arrives, className }: { arrives: boolean; className?: string }) {
  const t = useExtracted();
  const format = useFormatter();
  const formatDuration = useFormatDuration();
  const { summary } = useSessionSummary();

  return (
    <StageReadouts className={className}>
      <Readout
        label={t({
          description: 'Under a duration such as "14 min": how long the learner studied today.',
          message: "studied",
        })}
        size="stage"
      >
        <BigQuantity>{formatDuration(Math.max(1, summary.minutes))}</BigQuantity>
      </Readout>

      <Readout label={t("Brain Power")} size="stage">
        {arrives ? (
          <BrainPowerCount points={summary.brainPower} />
        ) : (
          <span className="text-brain-text">{`+${format.number(summary.brainPower)}`}</span>
        )}
      </Readout>
    </StageReadouts>
  );
}

export function DoneForToday({ arrives }: { arrives: boolean }) {
  const t = useExtracted();
  const { goalKind, localDate, summary } = useSessionSummary();

  return (
    <>
      <StageObject>
        <StageWeek
          arrives={arrives}
          days={summary.week.days}
          examGoal={goalKind === "exam"}
          localDate={localDate}
        />
      </StageObject>
      <StageTitle>{t("Done for today")}</StageTitle>
      <DayReadouts arrives={arrives} />
    </>
  );
}

export function GoalNumber({
  arrives,
  rise,
}: {
  arrives: boolean;
  rise: NonNullable<ReturnType<typeof useGoalRise>>;
}) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <>
      <StageObject>
        <StageGoal arrives={arrives} before={rise.before} gained={rise.gained} />
      </StageObject>
      <StageTitle>{rise.title}</StageTitle>
      <StageLabel tone="success">
        <ArrowUpIcon aria-hidden="true" />
        {t({
          description:
            "After an up arrow, under the goal's progress: how many percentage points today added.",
          message: "{points} today",
          values: { points: format.number(rise.points) },
        })}
      </StageLabel>
    </>
  );
}

export function Tomorrow({ claim }: { claim: ReturnType<typeof useReminderClaim>["status"] }) {
  const t = useExtracted();
  const { reminder, reminderActions, summary } = useSessionSummary();
  // Showing the offer claims it, so a summary read again comes back without one; it stays for this visit.
  const offer = useFirstValue(summary.reminderOffer);
  const title = summary.tomorrow?.title;

  return (
    <>
      <StageObject>
        <span className="flex w-full items-center">
          <StopsLine
            className="w-auto"
            label={t("Tomorrow")}
            next={0}
            state="later"
            stops={[{ done: false, kind: "lesson" }]}
          />
          <span className="from-surface-3 h-0.5 flex-1 bg-linear-to-r to-transparent" />
        </span>
      </StageObject>

      {title && <StageKicker>{t("Tomorrow")}</StageKicker>}
      <StageTitle>{title ?? t("Tomorrow")}</StageTitle>

      {reminder && reminderActions && offer && (
        <div className="row-start-5 mt-8 w-full">
          <ReminderRow
            actions={reminderActions}
            claim={claim}
            reminder={reminder}
            time={offer.time}
          />
        </div>
      )}
    </>
  );
}
