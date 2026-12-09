"use client";

import { useExtracted } from "next-intl";
import { StageObject, StageReadouts, StageTitle } from "../../_components/stage";
import { StageWeek } from "../../_components/stage-objects";
import { useDaysThisWeek } from "../../_components/week-days-row";
import { ReminderTimeReadout, type ShownReminderAsk } from "../../reminders/reminder-offer";
import { type StoryBeat } from "./story-beats";

/**
 * The day's first finished activity closing its ring in the week. With `ask`, the learner's one
 * offer of a daily reminder: tomorrow's ring holds a bell over the time it would come. `reminded`
 * keeps the bell once they took it.
 */
export function WeekScreen({
  arrives,
  ask,
  beat,
  reminded = false,
}: {
  arrives: boolean;
  ask: ShownReminderAsk | null;
  beat: Extract<StoryBeat, { kind: "week" }>;
  reminded?: boolean;
}) {
  const t = useExtracted();
  const daysThisWeek = useDaysThisWeek();

  return (
    <>
      <StageObject>
        <StageWeek
          arrives={arrives}
          days={beat.days}
          reminder={Boolean(ask) || reminded}
          today={beat.today}
        />
      </StageObject>
      <StageTitle>
        {ask
          ? t({
              description:
                "Asks the learner, after today's study, whether to be reminded at this time every day.",
              message: "Same time tomorrow?",
            })
          : daysThisWeek(beat.days)}
      </StageTitle>
      {ask && (
        <StageReadouts>
          <ReminderTimeReadout shown={ask} />
        </StageReadouts>
      )}
    </>
  );
}
