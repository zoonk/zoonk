"use client";

import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { createContext, use } from "react";
import { type ReminderOfferActions } from "../../reminders/reminder-offer";
import { type DayStep, type StudySessionSummary } from "../session-types";

export type SessionSummaryActions = {
  /** Re-reads a stale summary without preparing or starting more content. */
  refresh: () => void;
  keepGoing: () => Promise<boolean>;
  /** First visit, manual revisit, navigation away, or a failed request. */
  visit: (visitId: string) => Promise<boolean | "left" | null>;
};

export type SummaryGoalKind = "exam" | "explain" | "language" | "learn";

type SessionSummaryValue = {
  actions: SessionSummaryActions;
  /** The day's steps as they stand, for the line "Done for now" shows; null where they aren't read. */
  day: { blocks: readonly DayStep[]; minutesLeft: number; nextPosition: number | null } | null;
  exitHref: string;
  goalKind: SummaryGoalKind;
  /** The learner's local day this session belongs to. */
  localDate: Date;
  mistakesHref: string | null;
  /** The learner's reminder as the page read it; null where the day's end doesn't offer it. */
  reminder: StudyReminderView | null;
  reminderActions?: ReminderOfferActions;
  signUpHref: string | null;
  stopped: boolean;
  summary: StudySessionSummary;
};

const SessionSummaryContext = createContext<SessionSummaryValue | null>(null);

export function SessionSummaryProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: SessionSummaryValue;
}) {
  return <SessionSummaryContext value={value}>{children}</SessionSummaryContext>;
}

export function useSessionSummary(): SessionSummaryValue {
  const value = use(SessionSummaryContext);

  if (!value) {
    throw new Error("Summary components must be used within SessionSummary");
  }

  return value;
}
