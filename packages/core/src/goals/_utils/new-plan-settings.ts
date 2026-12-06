import { type GoalKind } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { DAYS_PER_WEEK } from "../../plans/planner/plan-state";

function getWeekdayMinutes({
  dailyMinutes,
  studyDays,
}: {
  dailyMinutes: number;
  studyDays?: number[];
}) {
  if (!studyDays || new Set(studyDays).size === DAYS_PER_WEEK) {
    return null;
  }

  return Array.from({ length: DAYS_PER_WEEK }, (_, weekday) =>
    studyDays.includes(weekday) ? dailyMinutes : 0,
  );
}

/** The plan holds the exam subjects a goal is for, where every read of the exam's subjects finds them. */
function toScopeSettings(value: unknown): { examSubjects?: string[] } {
  const subjects = Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
  return subjects.length > 0 ? { examSubjects: subjects } : {};
}

/** A new goal's plan: it starts today in the learner's time zone, on the days they study. */
export function newPlanSettings({
  dailyMinutes,
  examSubjects,
  kind,
  studyDays,
  timeZone,
}: {
  dailyMinutes: number;
  examSubjects: unknown;
  kind: GoalKind;
  studyDays?: number[];
  timeZone: string;
}) {
  return {
    ...toScopeSettings(examSubjects),
    startDate: toIsoDate(getDateInTimeZone({ date: new Date(), timeZone })),
    ...(kind === "language" && { stopsAtAim: true }),
    weekdayMinutes: getWeekdayMinutes({ dailyMinutes, studyDays }),
  };
}
