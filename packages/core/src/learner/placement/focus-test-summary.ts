import { type Goal } from "@zoonk/db";
import { toIsoDate } from "../../plans/path/plan-date";
import {
  type FocusTestSummary,
  type SessionQuestions,
  type TodayFocusTest,
} from "./focus-test-contract";
import {
  FIRST_FOCUS_QUESTIONS,
  START_PACE_MS,
  getSessionQuestions,
  getSittingMinutes,
} from "./focus-test-rules";
import { isFocusTestStarted, readFocusTestRecord } from "./focus-test-state";
import { PLACEMENT_WEEK_DAYS } from "./placement-budget";
import { getGoalDay } from "./placement-day";

type TestGoal = Pick<Goal, "createdAt" | "details" | "kind">;

type TestDay = { goal: TestGoal; localDate: Date; timeZone: string };

/**
 * Whether an exam goal's sessions ask the test's questions on a day, from what the goal row keeps.
 * A goal placed before the test kept a summary may still have a subject to ask about.
 */
export function readSessionQuestions({ goal, localDate, timeZone }: TestDay): SessionQuestions {
  const record = readFocusTestRecord(goal);
  const summary = record?.summary;

  return getSessionQuestions({
    complete: summary?.complete ?? false,
    goalDay: getGoalDay({ createdAt: goal.createdAt, localDate, timeZone }),
    paused: Boolean(record?.pausedAt),
    skippedToday: record?.skippedOn === toIsoDate(localDate),
    started: isFocusTestStarted(goal),
    unaskedSubjects: summary ? summary.unasked > 0 : true,
  });
}

function toOffer({ paceMs, questions }: { paceMs: number; questions: number | null }) {
  return questions ? { minutes: getSittingMinutes({ paceMs, questions }), questions } : null;
}

/**
 * A focus is a choice between subjects, and only a date makes the time too short for all of them.
 * `subjects` is null for a goal placed before the test kept a summary, which a dated exam passes.
 */
export function suggestsFocus({
  dated,
  subjects,
}: {
  dated: boolean;
  subjects: number | null;
}): boolean {
  return dated && (subjects === null || subjects > 1);
}

export function isSameFocus(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((area) => b.includes(area));
}

function getSavedOfferQuestions(record: ReturnType<typeof readFocusTestRecord>): number | null {
  const { summary } = record ?? {};
  const questions = summary?.offerQuestions;

  if (!questions) {
    return null;
  }

  return summary.asked > 0 ? questions : Math.min(questions, FIRST_FOCUS_QUESTIONS);
}

function getOfferPace(record: ReturnType<typeof readFocusTestRecord>): number {
  const { sitting, summary } = record ?? {};

  if (sitting?.kind === "first" || (!sitting && !summary?.asked)) {
    return START_PACE_MS;
  }

  return summary?.paceMs ?? START_PACE_MS;
}

/**
 * The test as the plan's row shows it, read off the goal row. Null for a goal that isn't an exam.
 * A goal placed before the test kept a summary has no numbers until its next test answer.
 */
export function readFocusTestSummary({
  goal,
  ...day
}: Omit<TestDay, "goal"> & { goal: TestGoal & Pick<Goal, "targetDate"> }): FocusTestSummary | null {
  if (goal.kind !== "exam") {
    return null;
  }

  const record = readFocusTestRecord(goal);
  const summary = record?.summary ?? null;
  const sitting = record?.sitting ?? null;
  const left = sitting ? sitting.questions - sitting.answered : 0;
  const paceMs = getOfferPace(record);
  const answered = summary ? summary.asked > 0 : isFocusTestStarted(goal);
  const rested = answered ? "checked" : "notStarted";

  return {
    offer: toOffer({ paceMs, questions: left > 0 ? left : getSavedOfferQuestions(record) }),
    sessionQuestions: readSessionQuestions({ goal, ...day }),
    sitting: sitting && { answered: sitting.answered, questions: sitting.questions },
    state: left > 0 ? "sitting" : rested,
    suggestsFocus: suggestsFocus({
      dated: goal.targetDate !== null,
      subjects: summary?.total ?? null,
    }),
  };
}

/**
 * Today's one suggestion to take the test: in the goal's first week, while the test isn't started
 * and the learner hasn't dismissed it.
 */
export function readTodayFocusTest({ goal, localDate, timeZone }: TestDay): TodayFocusTest | null {
  const record = readFocusTestRecord(goal);
  const summary = record?.summary;

  const suggests =
    goal.kind === "exam" &&
    summary &&
    summary.total > 1 &&
    !record.dismissedAt &&
    !isFocusTestStarted(goal) &&
    getGoalDay({ createdAt: goal.createdAt, localDate, timeZone }) < PLACEMENT_WEEK_DAYS;

  const offer = suggests
    ? toOffer({ paceMs: getOfferPace(record), questions: getSavedOfferQuestions(record) })
    : null;

  return offer && { minutes: offer.minutes };
}
