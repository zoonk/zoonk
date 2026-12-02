"use client";

import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { type ReminderOfferActions } from "../../reminders/reminder-offer";
import { type StudySessionSummary } from "../session-types";
import {
  type SessionSummaryActions,
  SessionSummaryProvider,
  type SummaryGoalKind,
} from "./summary-context";
import { SummarySteps } from "./summary-steps";

export type { SummaryGoalKind } from "./summary-context";

type SummaryDay = React.ComponentProps<typeof SessionSummaryProvider>["value"]["day"];

/**
 * Where the day's study ends: the day's end after its last task (Done for today, the goal's
 * number, Tomorrow), or "Done for now" when the learner stopped with steps left.
 */
export function SessionSummary({
  actions,
  day = null,
  exitHref,
  goalKind,
  localDate,
  mistakesHref = null,
  reminder = null,
  reminderActions,
  signUpHref = null,
  stopped = false,
  summary,
}: {
  actions: SessionSummaryActions;
  day?: SummaryDay;
  exitHref: string;
  goalKind: SummaryGoalKind;
  localDate: Date;
  mistakesHref?: string | null;
  reminder?: StudyReminderView | null;
  reminderActions?: ReminderOfferActions;
  signUpHref?: string | null;
  stopped?: boolean;
  summary: StudySessionSummary;
}) {
  // Showing the offer claims it, so the page read again comes back without the reminder: the one
  // this visit opened with stays.
  const offered = useFirstValue(reminder);

  return (
    <SessionSummaryProvider
      value={{
        actions,
        day,
        exitHref,
        goalKind,
        localDate,
        mistakesHref,
        reminder: offered,
        reminderActions,
        signUpHref,
        stopped,
        summary,
      }}
    >
      <SummarySteps />
    </SessionSummaryProvider>
  );
}
