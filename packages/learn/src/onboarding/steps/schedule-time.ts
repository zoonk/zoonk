import {
  type PlanTimeAdviceInput,
  type PlanTimeToCover,
} from "@zoonk/core/plans/time-advice-contract";
import { type TimeLine, getSuggestedMinutes, isBusyLine } from "../../_utils/time-answer";

export type StudyWeek = Omit<PlanTimeAdviceInput, "dailyMinutes"> & { studyDays: number[] };

/** The goals typed together share the day's time; `place` is the shown goal's among them, the main one 0. */
export type GoalsTogether = { count: number; place: number };

export function toStudyWeek({
  days,
  minutes,
  weekend,
}: {
  days: number[];
  minutes: number;
  weekend: number | null;
}): StudyWeek {
  return weekend === null || weekend === minutes
    ? { studyDays: days }
    : { studyDays: days, weekendMinutes: weekend };
}

/** The weekend's own time stays even when it equals the weekdays': only the weekdays' time is searched. */
export function toFindWeek({
  days,
  weekend,
}: {
  days: number[];
  weekend: number | null;
}): StudyWeek {
  return weekend === null ? { studyDays: days } : { studyDays: days, weekendMinutes: weekend };
}

/**
 * The time follows the plan's suggestion while the learner hasn't picked one, where the screen
 * started on one. Until the plan's first answer, the screen's own time shows, so there's always a
 * time to save.
 */
export function getShownMinutes({
  fallback,
  first,
  found,
  picked,
}: {
  fallback: number;
  first: PlanTimeToCover | null;
  found: PlanTimeToCover | null;
  picked: number | null;
}): number {
  if (picked !== null) {
    return picked;
  }

  const firstSuggested = getSuggestedMinutes(first);

  if (firstSuggested === null) {
    return fallback;
  }

  return getSuggestedMinutes(found) ?? firstSuggested;
}

/**
 * The time shown is the one the suggestion will replace: before the plan's first answer, or the
 * suggestion for the days before a change. It's marked as updating; Continue still saves it.
 */
export function waitsForSuggestion({
  failed,
  first,
  follows,
  found,
  picked,
}: {
  failed: boolean;
  first: PlanTimeToCover | null;
  /** The screen starts on the plan's suggestion: a dated goal that doesn't open on its own time. */
  follows: boolean;
  found: PlanTimeToCover | null;
  picked: number | null;
}): boolean {
  if (picked !== null || found !== null || failed) {
    return false;
  }

  return first === null ? follows : getSuggestedMinutes(first) !== null;
}

/** While the line is worked out again, the last one stays in place, marked as updating. */
export function getShownLine({ last, now }: { last: TimeLine; now: TimeLine }): {
  line: TimeLine;
  updating: boolean;
} {
  const updating = isBusyLine(now) && !isBusyLine(last);
  return { line: updating ? last : now, updating };
}

/** Picking the suggested time again follows the suggestion as the days change, where it's followed. */
export function toPickedMinutes({
  first,
  found,
  minutes,
}: {
  first: PlanTimeToCover | null;
  found: PlanTimeToCover | null;
  minutes: number;
}): number | null {
  const follows = getSuggestedMinutes(first) !== null;
  return follows && getSuggestedMinutes(found) === minutes ? null : minutes;
}
