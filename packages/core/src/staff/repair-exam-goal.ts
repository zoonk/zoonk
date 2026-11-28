import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type Goal, prisma } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { findOfferedChoices } from "../exams/choices/choose-exam-option";
import { type ExamChoice, isSamePick } from "../exams/choices/exam-choices";
import { loadExamPicks } from "../exams/choices/load-exam-choices";
import {
  type GoalAnswerInput,
  hasGoalAnswer,
  isInvalidGoalAnswer,
} from "../view-models/onboarding/_utils/onboarding-answer-details";
import { saveAnswerInputs } from "../view-models/onboarding/_utils/save-onboarding-answer";
import { settleGoalAnswer } from "../view-models/onboarding/answer-onboarding-question";
import { getStaffActor } from "./get-staff-actor";

type Answer = { choice: ExamChoice } | { country: string };

type GoalAnswers = { contentCountry: string | null; examChoices: readonly ExamChoice[] };

type Refusal = {
  status: "conflict" | "forbidden" | "invalid" | "missingScope" | "notFound" | "unauthorized";
};

export type ExamGoalRepairResult =
  | Refusal
  | { after: GoalAnswers; before: GoalAnswers; status: "applied" | "preview" | "unchanged" };

type RepairInput = Extract<GoalAnswerInput, { question: "contentCountry" | "examChoice" }>;

function holdsAnswer({ answers, input }: { answers: GoalAnswers; input: RepairInput }): boolean {
  if (input.question === "contentCountry") {
    return answers.contentCountry === input.country;
  }

  return (input.choices ?? []).every((choice) =>
    answers.examChoices.some((pick) => isSamePick(pick, choice)),
  );
}

async function toAnswerInput({
  answer,
  goal,
}: {
  answer: Answer;
  goal: Goal;
}): Promise<RepairInput | null> {
  if ("country" in answer) {
    const input = { country: answer.country, question: "contentCountry" } as const;
    return isInvalidGoalAnswer({ current: goal, input }) ? null : input;
  }

  const offered = await findOfferedChoices({ choices: [answer.choice], goal });

  return offered
    ? { choices: offered, question: "examChoice", timeZone: goal.timezone ?? undefined }
    : null;
}

async function readAnswers(goalId: string): Promise<GoalAnswers> {
  const [goal, picks] = await Promise.all([
    prisma.goal.findUniqueOrThrow({ select: { contentCountry: true }, where: { id: goalId } }),
    loadExamPicks(goalId),
  ]);

  return { contentCountry: goal.contentCountry, examChoices: picks.examChoices };
}

function withAnswer({ answers, input }: { answers: GoalAnswers; input: RepairInput }): GoalAnswers {
  return input.question === "contentCountry"
    ? { ...answers, contentCountry: input.country }
    : { ...answers, examChoices: [...answers.examChoices, ...(input.choices ?? [])] };
}

async function saveMissingAnswer({
  before,
  goal,
  input,
}: {
  before: GoalAnswers;
  goal: Goal;
  input: RepairInput;
}): Promise<ExamGoalRepairResult> {
  const saved = await saveAnswerInputs({ goal, input, onlyIfMissing: true });

  if (saved.status !== "saved") {
    return { status: saved.status === "notFound" ? "notFound" : "invalid" };
  }

  if (saved.goalIds.includes(goal.id)) {
    await settleGoalAnswer({ goal, goalIds: saved.goalIds, input });
  }

  const after = await readAnswers(goal.id);

  if (saved.goalIds.includes(goal.id)) {
    return { after, before, status: "applied" };
  }

  return holdsAnswer({ answers: after, input })
    ? { after, before, status: "unchanged" }
    : { status: "conflict" };
}

/**
 * Fills one answer an active exam goal is missing, for a release repair by a staff login, only
 * where the learner's own words state it, and never over an answer the learner gave. It saves the
 * learner's own answer, so research, plan and curriculum follow as they would after it and
 * finished lessons stay. A preview writes nothing; applying needs the repair scope.
 */
export async function repairExamGoal({
  answer,
  apply,
  goalId,
}: {
  answer: Answer;
  apply: boolean;
  goalId: string;
}): Promise<ExamGoalRepairResult> {
  const actor = await getStaffActor(apply ? STAFF_REPAIR_SCOPE : undefined);
  const identified = "userId" in actor ? actor : null;

  const audit = (fields: object) =>
    logInfo(
      JSON.stringify({
        actorUserId: identified?.userId ?? null,
        clientId: identified?.clientId ?? null,
        event: "staff.exam-goal-repair",
        goalId,
        ...fields,
      }),
    );

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const goal = await prisma.goal.findFirst({
    where: { id: goalId, kind: "exam", status: "active" },
  });

  if (!goal) {
    return { status: "notFound" };
  }

  const [before, input] = await Promise.all([
    readAnswers(goal.id),
    toAnswerInput({ answer, goal }),
  ]);

  if (!input) {
    return { status: "invalid" };
  }

  if (holdsAnswer({ answers: before, input })) {
    return { after: before, before, status: "unchanged" };
  }

  if (hasGoalAnswer({ current: goal, input, picked: before.examChoices })) {
    return { status: "conflict" };
  }

  if (!apply) {
    audit({ learnerId: goal.userId, status: "preview" });
    return { after: withAnswer({ answers: before, input }), before, status: "preview" };
  }

  const result = await saveMissingAnswer({ before, goal, input });

  audit({
    learnerId: goal.userId,
    ...("after" in result && { after: result.after, before: result.before }),
    status: result.status,
  });

  return result;
}
