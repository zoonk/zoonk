import { type Goal } from "@zoonk/db";
import { type FocusTestSummary, type TodayFocusTest } from "./focus-test-contract";
import { FIRST_FOCUS_QUESTIONS } from "./focus-test-rules";
import { isFocusTestStarted, readFocusTestRecord } from "./focus-test-state";
import { getTestMinutes } from "./test-minutes";

type TestGoal = Pick<Goal, "details" | "kind">;

/**
 * Whether an exam goal's Focus test still asks, from what the goal row keeps: from its start until
 * nothing useful is left to ask.
 */
export function readFocusTestAsking(goal: TestGoal): boolean {
  return isFocusTestStarted(goal) && !readFocusTestRecord(goal)?.summary?.complete;
}

function toOffer(questions: number | null) {
  return questions ? { minutes: getTestMinutes(questions), questions } : null;
}

/**
 * A focus is a choice between subjects. `subjects` is null for a goal placed before the test kept
 * a summary.
 */
export function suggestsFocus(subjects: number | null): boolean {
  return subjects === null || subjects > 1;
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

/**
 * The test as the plan's row shows it, read off the goal row. Null for a goal that isn't an exam.
 * A goal placed before the test kept a summary has no numbers until its next test answer.
 */
export function readFocusTestSummary({ goal }: { goal: TestGoal }): FocusTestSummary | null {
  if (goal.kind !== "exam") {
    return null;
  }

  const record = readFocusTestRecord(goal);
  const summary = record?.summary ?? null;
  const sitting = record?.sitting ?? null;
  const left = sitting && !sitting.end ? sitting.questions - sitting.answered : 0;
  const answered = summary ? summary.asked > 0 : isFocusTestStarted(goal);
  const rested = answered ? "checked" : "notStarted";

  return {
    offer: toOffer(left > 0 ? left : getSavedOfferQuestions(record)),
    sitting: sitting && { answered: sitting.answered, questions: sitting.questions },
    state: left > 0 ? "sitting" : rested,
    suggestsFocus: suggestsFocus(summary?.total ?? null),
  };
}

/**
 * Today's one suggestion to take the test: until the goal's first set of lessons is finished, the
 * test is started or the learner dismisses it.
 */
export function readTodayFocusTest({
  firstBlockFinished,
  goal,
}: {
  firstBlockFinished: boolean;
  goal: TestGoal;
}): TodayFocusTest | null {
  const record = readFocusTestRecord(goal);
  const summary = record?.summary;

  const suggests =
    goal.kind === "exam" &&
    summary &&
    summary.total > 1 &&
    !record.dismissedAt &&
    !firstBlockFinished &&
    !isFocusTestStarted(goal);

  const offer = suggests ? toOffer(getSavedOfferQuestions(record)) : null;

  return offer && { minutes: offer.minutes };
}
