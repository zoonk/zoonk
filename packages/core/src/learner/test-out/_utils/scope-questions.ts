import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { loadQuestionBank } from "../../../library/items/load-question-bank";
import { loadNonObjectiveSkillIds } from "../../../lookahead/placement-item-skills";
import { getAnswerTimeZone } from "../../_utils/owned-goal";
import { type TestOutScope } from "../test-out-contract";
import { pickTestOutSkills } from "../test-out-rules";
import { getChapterTestOutSkills, loadSkillItems } from "./chapter-items";
import { listLevelTopicIds, pickLevelQuestions } from "./level-topics";
import { loadTestOutPlan } from "./test-out-plan";
import { pickTopicQuestions } from "./topic-questions";

type TestOutQuestionRef = { id: string; skillId: string };

export type ScopeQuestions =
  | { status: "notFound" | "nothingToSkip" }
  | {
      /** Empty until every topic it asks about has its questions. */
      questions: TestOutQuestionRef[];
      status: "ready";
      /** What a run must write first: a chapter's topics, or the one topic and the recording a level lacks. */
      write: { listening: boolean; skillIds: string[] } | null;
    };

type ScopeGoal = Pick<
  Goal,
  | "examBlueprintId"
  | "id"
  | "kind"
  | "language"
  | "primaryCourseId"
  | "targetLanguage"
  | "timezone"
  | "userId"
>;

function interleave(picks: readonly TestOutQuestionRef[][]): TestOutQuestionRef[] {
  const rounds = Math.max(0, ...picks.map((pick) => pick.length));

  return Array.from({ length: rounds }).flatMap((_, round) =>
    picks.flatMap((pick) => pick[round] ?? []),
  );
}

async function pickChapterQuestions({
  chapterId,
  goal,
  tx,
  userId,
}: {
  chapterId: string;
  goal: ScopeGoal;
  tx: TransactionClient;
  userId: string;
}): Promise<ScopeQuestions> {
  const plan = await loadTestOutPlan(goal.id, { goal, tx });
  const eligible = getChapterTestOutSkills({ chapterId, plan });

  if (eligible.status !== "ready") {
    return eligible;
  }

  const sampled = pickTestOutSkills(eligible.skills).map((skill) => skill.id);

  const items = await loadSkillItems({
    bank: await loadQuestionBank({ goal, tx }),
    examBlueprintId: goal.examBlueprintId,
    skillIds: sampled,
    tx,
    userId,
  });

  const picks = sampled.map((skillId) => ({
    questions: pickTopicQuestions(
      items.filter((item) => item.skillId === skillId && !item.seen),
    ).map(({ id }) => ({ id, skillId })),
    skillId,
  }));

  const missing = picks.filter((pick) => pick.questions.length === 0).map((pick) => pick.skillId);

  return {
    questions: missing.length > 0 ? [] : interleave(picks.map((pick) => pick.questions)),
    status: "ready",
    write: missing.length > 0 ? { listening: false, skillIds: missing } : null,
  };
}

async function pickLevelScopeQuestions({
  goal,
  level,
  tx,
  userId,
}: {
  goal: ScopeGoal;
  level: Extract<TestOutScope, { level: string }>["level"];
  tx: TransactionClient;
  userId: string;
}): Promise<ScopeQuestions> {
  if (goal.kind !== "language" || !goal.targetLanguage) {
    return { status: "notFound" };
  }

  const skillIds = await listLevelTopicIds({
    goalId: goal.id,
    level,
    timeZone: getAnswerTimeZone({ goal }),
    tx,
    userId,
  });

  if (skillIds.length === 0) {
    return { status: "nothingToSkip" };
  }

  const { listening, questions, reading } = await pickLevelQuestions({
    bank: await loadQuestionBank({ goal, tx }),
    skillIds,
    tx,
    userId,
  });

  if (questions.length > 0) {
    return { questions, status: "ready", write: null };
  }

  const unwritten = reading ? new Set<string>() : await loadNonObjectiveSkillIds(goal.id, tx);
  const topic = reading ? undefined : skillIds.find((skillId) => !unwritten.has(skillId));

  return {
    questions,
    status: "ready",
    write: { listening: !listening, skillIds: topic ? [topic] : [] },
  };
}

/** The questions a new sitting asks: a chapter samples its topics, a level one reading and one listening topic. */
export async function pickScopeQuestions(input: {
  goal: ScopeGoal;
  scope: TestOutScope;
  tx: TransactionClient;
  userId: string;
}): Promise<ScopeQuestions> {
  const { scope } = input;

  const picked = await ("chapterId" in scope
    ? pickChapterQuestions({ ...input, chapterId: scope.chapterId })
    : pickLevelScopeQuestions({ ...input, level: scope.level }));

  return picked.status === "ready"
    ? { ...picked, questions: picked.questions.map((ref) => ({ ...ref, sortsOptions: true })) }
    : picked;
}
