import { type Goal } from "@zoonk/db";
import { isCountryCode } from "@zoonk/utils/countries";
import { isJsonObject } from "@zoonk/utils/json";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { type ExamChoice } from "../../../exams/choices/exam-choices";
import { hasCountryReading, isCountryGoal } from "../../../goals/_utils/goal-content-country";
import { readPlacementAttempt } from "../../../learner/placement/_utils/placement-attempt-record";
import { type OnboardingAnswerInput } from "../onboarding-contract";
import { getAnsweredQuestions, getFollowUpQuestions, readExamTarget } from "../onboarding-steps";
import { getReasonDetails } from "./reason-answer";

/** Profile answers are saved on the learner before an answer reaches the goal. */
export type GoalAnswerInput = Exclude<
  OnboardingAnswerInput,
  { answer: unknown } | { question: "questionsLater" | "skipProfile" }
>;

type Details = Record<string, unknown>;

const LEVEL_ANSWER_KEYS = ["knownSubjects", "level", "placementRequested"];
const REASON_ANSWER_KEYS = ["reason", "reasonChoice", "targetScore"];
const ROLE_ANSWER_KEYS = ["role", "targetPosition", "tasks"];

/** What an answer can write, so a cleared or skipped field doesn't keep the one it replaces. */
function getReplacedKeys({
  details,
  input,
}: {
  details: Details;
  input: GoalAnswerInput;
}): readonly string[] {
  switch (input.question) {
    case "level":
      return LEVEL_ANSWER_KEYS;
    case "reason":
      return REASON_ANSWER_KEYS;
    case "role":
      return ROLE_ANSWER_KEYS;
    case "target":
      return [getTargetField(details)];
    case "buddy":
    case "contentCountry":
    case "examChoice":
    case "followUps":
    case "placement":
    case "purpose":
    case "targetDate":
      return [];
    default:
      return input satisfies never;
  }
}

export function withoutReplacedAnswer({
  details,
  input,
}: {
  details: Details;
  input: GoalAnswerInput;
}): Details {
  const replaced = new Set(getReplacedKeys({ details, input }));
  return Object.fromEntries(Object.entries(details).filter(([key]) => !replaced.has(key)));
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
    const { attempt, result } = readPlacementAttempt(current);

    if (!attempt && result) {
      return result.attemptId !== input.attemptId;
    }

    return true;
  }

  // An exam's country is required: another country's exam of the same name is another exam.
  return (
    input.question === "contentCountry" &&
    (!takesCountryAnswer(current) ||
      (input.country === null && current.kind === "exam") ||
      (input.country !== null && !isCountryCode(input.country)))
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
