import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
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
import { getGoalRepairActor } from "./_utils/goal-repair-actor";
import { canTakePaper, readExamName, saveExamPaper } from "./_utils/save-exam-paper";

type LearnerAnswer = { choice: ExamChoice } | { country: string };

type Answer = LearnerAnswer | { paper: string };

type GoalAnswers = {
  contentCountry: string | null;
  examChoices: readonly ExamChoice[];
  examName: string | null;
  examSubjects: readonly string[];
};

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
  answer: LearnerAnswer;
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
  /** A save between the goal's read and the plan's must not pair an old exam name with new picks. */
  const [goal, picks] = await prisma.$transaction(
    (tx) =>
      Promise.all([
        tx.goal.findUniqueOrThrow({
          select: { contentCountry: true, details: true },
          where: { id: goalId },
        }),
        loadExamPicks(goalId, tx),
      ]),
    { isolationLevel: "RepeatableRead" },
  );

  return {
    contentCountry: goal.contentCountry,
    examChoices: picks.examChoices,
    examName: readExamName(goal.details),
    examSubjects: picks.examSubjects,
  };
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
    await settleGoalAnswer({ goal, input });
  }

  const after = await readAnswers(goal.id);

  if (saved.goalIds.includes(goal.id)) {
    return { after, before, status: "applied" };
  }

  return holdsAnswer({ answers: after, input })
    ? { after, before, status: "unchanged" }
    : { status: "conflict" };
}

async function repairExamPaper({
  apply,
  audit,
  goal,
  paper,
}: {
  apply: boolean;
  audit: (fields: object) => void;
  goal: Goal;
  paper: string;
}): Promise<ExamGoalRepairResult> {
  const before = await readAnswers(goal.id);

  if (before.examName === paper) {
    return { after: before, before, status: "unchanged" };
  }

  if (!canTakePaper(before.examSubjects)) {
    return { status: "invalid" };
  }

  if (!apply) {
    audit({ learnerId: goal.userId, status: "preview" });
    return { after: { ...before, examName: paper, examSubjects: [] }, before, status: "preview" };
  }

  const status = await saveExamPaper({ goalId: goal.id, paper, userId: goal.userId });

  if (status === "invalid") {
    audit({ learnerId: goal.userId, status });
    return { status };
  }

  if (status === "applied") {
    revalidateCacheTags([getGoalsCacheTag(goal.userId), getLearnerModelCacheTag(goal.userId)]);
  }

  const after = await readAnswers(goal.id);
  audit({ after, before, learnerId: goal.userId, status });

  return { after, before, status };
}

/**
 * Fills one answer an active exam goal is missing, for a release repair by a staff login, only
 * where the learner's own words state it, and never over an answer the learner gave. It saves the
 * learner's own answer, so research, plan and curriculum follow as they would after it and
 * finished lessons stay. A paper names the one subject the learner prepares of an exam taken as
 * separate papers as the goal's exam. A preview writes nothing; applying needs the repair scope.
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
  const { actor, audit } = await getGoalRepairActor({
    apply,
    event: "staff.exam-goal-repair",
    goalId,
  });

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

  if ("paper" in answer) {
    return repairExamPaper({ apply, audit, goal, paper: answer.paper });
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
