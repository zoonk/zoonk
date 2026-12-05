import { type Goal } from "@zoonk/db";
import { isCountryCode } from "@zoonk/utils/countries";
import { isJsonObject } from "@zoonk/utils/json";
import { type ExamChoice } from "../../../exams/choices/exam-choices";
import { hasCountryReading, isCountryGoal } from "../../../goals/_utils/goal-content-country";
import { type LanguageFocus } from "../../../language/aims/language-focus";
import { readPlacementAttempt } from "../../../learner/placement/_utils/placement-attempt-record";
import { type OnboardingAnswerInput } from "../onboarding-contract";
import { getAnsweredQuestions, getFollowUpQuestions, readExamTarget } from "../onboarding-steps";
import { getReasonDetails } from "./reason-answer";

/** Profile answers are saved on the learner before an answer reaches the goal. */
export type GoalAnswerInput = Exclude<
  OnboardingAnswerInput,
  { answer: unknown } | { question: "skipProfile" }
>;

type Details = Record<string, unknown>;

const LEVEL_ANSWER_KEYS = new Set(["knownSubjects", "level", "placementRequested"]);
const REASON_ANSWER_KEYS = new Set(["reason", "targetScore"]);

export function withoutReplacedAnswer({
  details,
  input,
}: {
  details: Details;
  input: GoalAnswerInput;
}): Details {
  if (input.question === "reason") {
    return Object.fromEntries(
      Object.entries(details).filter(([key]) => !REASON_ANSWER_KEYS.has(key)),
    );
  }

  return input.question === "level"
    ? Object.fromEntries(Object.entries(details).filter(([key]) => !LEVEL_ANSWER_KEYS.has(key)))
    : details;
}

function compactAnswers(answers: Record<string, string | null | undefined>): Details {
  return Object.fromEntries(Object.entries(answers).filter(([, value]) => value));
}

function getTargetField(details: Details): "targetNote" | "targetPosition" | "targetScore" {
  switch (readExamTarget(details)) {
    case "position":
      return "targetPosition";
    case "score":
      return "targetScore";
    case "admission":
    case null:
      return "targetNote";
    default:
      return "targetNote";
  }
}

export function getDetailChanges({
  cardFocus,
  details,
  input,
}: {
  /** A language goal's card focus while its plan isn't revealed, which a reason answer recomputes. */
  cardFocus?: LanguageFocus;
  details: Details;
  input: GoalAnswerInput;
}): Details {
  switch (input.question) {
    case "contentCountry":
      return { contentCountrySource: input.country === null ? "default" : "picked" };
    case "purpose":
      return { purpose: input.purpose };
    case "role":
      return compactAnswers({
        role: input.role,
        targetPosition: input.targetPosition,
        tasks: input.tasks,
      });
    case "reason":
      return getReasonDetails({ cardFocus, input });
    case "target":
      return input.target ? { [getTargetField(details)]: input.target } : {};
    case "followUps":
      return {
        followUps: getFollowUpQuestions(details).map((question, index) => ({
          answer: input.answers[index] ?? null,
          question,
        })),
      };
    case "level":
      return {
        ...(input.level ? { level: input.level } : {}),
        ...(input.requestPlacement && { placementRequested: true }),
        ...(input.knownSubjects?.length ? { knownSubjects: input.knownSubjects } : {}),
      };
    case "schedule":
      return { placementPassed: true };
    case "buddy":
    case "examChoice":
    case "placement":
    case "targetDate":
      return {};
    default:
      return {};
  }
}

/** An exam goal read before readings recorded whether its country matters takes its first one. */
function takesCountryAnswer(goal: Goal): boolean {
  return isCountryGoal(goal) || (goal.kind === "exam" && !hasCountryReading(goal));
}

export function isInvalidGoalAnswer({
  current,
  input,
}: {
  current: Goal;
  input: GoalAnswerInput;
}): boolean {
  if (input.question === "reason") {
    return current.kind !== "language";
  }

  if (input.question === "placement" && input.attemptId) {
    const { attempt, finishedParts, result } = readPlacementAttempt(current);

    if (!attempt && result?.courseStart) {
      return result.attemptId !== input.attemptId;
    }

    return (attempt?.id ?? result?.attemptId) !== input.attemptId || finishedParts.length === 0;
  }

  return (
    input.question === "contentCountry" &&
    (!takesCountryAnswer(current) || (input.country !== null && !isCountryCode(input.country)))
  );
}

export function getCountryAnswerData(input: GoalAnswerInput) {
  return input.question === "contentCountry" ? { contentCountry: input.country } : {};
}

/** Whether the goal already holds an answer to this country or option question, skipped included. */
export function hasGoalAnswer({
  current,
  input,
  picked,
}: {
  current: Goal;
  input: GoalAnswerInput;
  picked: readonly ExamChoice[];
}): boolean {
  if (input.question === "contentCountry") {
    const details = isJsonObject(current.details) ? current.details : {};

    return (
      current.contentCountry !== null || getAnsweredQuestions(details).includes("contentCountry")
    );
  }

  return (
    input.question === "examChoice" &&
    (input.choices ?? []).some(({ group }) => picked.some((pick) => pick.group === group))
  );
}
