import {
  type Attempt,
  type Goal,
  type LearnerSkill,
  type Plan,
  type Subscription,
  prisma,
  sql,
} from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { findActiveSubscription } from "../../auth/subscription";
import {
  CHECKPOINT_LEDGER_KINDS,
  WEEKLY_TRICKSTER_LEDGER_KIND,
} from "../../checkpoints/_utils/checkpoint-results";
import { getExamPrepAccess as getTierExamPrep } from "../../entitlements/limits";
import { loadAnswerPerItem } from "../../learner/_utils/answer-per-item";
import { getSkillOwners, loadGoalPlan } from "../../learner/_utils/goal-skill-graph";
import { toSkillStatus } from "../../learner/_utils/skill-status";
import { isFadingRetrievability } from "../../learner/mastery-state";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { FULL_REVIEW_LEDGER_KIND } from "../../sessions/_utils/block-events";
import { getExamPrepAccess } from "../../sessions/_utils/exam-access";
import {
  type MockResult,
  type PreparationSkill,
  type PreparationTestKind,
  type UnseenAnswer,
} from "../preparation-math";
import { type MeasuredSkill, type PlanReader, loadMeasuredSkills } from "./load-measured-skills";
import { loadSkillImportance } from "./skill-importance";

const DONT_KNOW = { dontKnow: true };
const DONT_KNOW_ANSWER = { answer: { equals: DONT_KNOW } };

async function loadUnseenAnswers({
  owners,
  skillIds,
  userId,
}: {
  owners: ReadonlyMap<string, string>;
  skillIds: string[];
  userId: string;
}): Promise<UnseenAnswer[]> {
  const firstAnswers = await loadAnswerPerItem<
    Pick<Attempt, "answeredAt" | "isCorrect" | "skillId"> & { isCold: boolean }
  >({
    columns: sql`answered_at AS "answeredAt", is_correct AS "isCorrect", skill_id AS "skillId",
      NOT from_lesson AS "isCold"`,
    order: "first",
    userId,
    where: sql`skill_id = ANY(${skillIds}::uuid[]) AND answer <> ${JSON.stringify(DONT_KNOW)}::jsonb`,
  });

  return firstAnswers.flatMap(({ isCold, skillId, ...answer }) => {
    const ownerSkillId = skillId ? owners.get(skillId) : undefined;
    return isCold && ownerSkillId ? [{ ...answer, skillId: ownerSkillId }] : [];
  });
}

const SHOWING_ANSWER = {
  OR: [
    { itemId: null },
    { fromLesson: true },
    { isCorrect: true, isPlacement: false, studySessionId: { not: null } },
  ],
};

async function loadFirstAnswers({ skillIds, userId }: { skillIds: string[]; userId: string }) {
  const rows = await prisma.attempt.groupBy({
    _min: { answeredAt: true },
    by: ["skillId"],
    where: { ...SHOWING_ANSWER, NOT: DONT_KNOW_ANSWER, skillId: { in: skillIds }, userId },
  });

  return new Map(
    rows.flatMap((row): [string, Date][] =>
      row.skillId && row._min.answeredAt ? [[row.skillId, row._min.answeredAt]] : [],
    ),
  );
}

function average(values: readonly number[]): number | null {
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function toPreparationSkill({
  firstAnswers,
  importance,
  learnerSkills,
  now,
  owners,
  skill,
}: {
  firstAnswers: ReadonlyMap<string, Date>;
  importance: ReadonlyMap<string, number>;
  learnerSkills: readonly LearnerSkill[];
  now: Date;
  owners: ReadonlyMap<string, string>;
  skill: MeasuredSkill;
}): PreparationSkill {
  const answered = skill.memberSkillIds.filter(
    (id) => firstAnswers.has(id) && owners.get(id) === skill.skillId,
  );

  const studiedAt =
    answered
      .map((id) => firstAnswers.get(id))
      .filter((date) => date !== undefined)
      .toSorted((a, b) => a.getTime() - b.getTime())[0] ?? null;

  const hasOwnMemory = learnerSkills.some((row) => row.skillId === skill.skillId && row.reps > 0);
  const remembered = hasOwnMemory && answered.length > 0 ? [skill.skillId] : answered;

  const statuses = remembered.map((id) =>
    toSkillStatus({ learnerSkill: learnerSkills.find((row) => row.skillId === id), now }),
  );

  const retrievability = average(
    statuses.flatMap((status) => (status.retrievability === null ? [] : [status.retrievability])),
  );

  return {
    areaId: skill.areaId,
    fading: isFadingRetrievability(retrievability),
    importance: importance.get(skill.skillId) ?? 1,
    retrievability,
    section: skill.section,
    skillId: skill.skillId,
    state: statuses[0]?.state ?? "new",
    studiedAt,
  };
}

type GoalTest = { kind: PreparationTestKind; mocksOnly: boolean };

type TestGoal = Pick<Goal, "kind">;

async function loadGoalTest({
  goal,
  subscription,
  userId,
}: {
  goal: TestGoal | null;
  subscription?: Subscription | null;
  userId: string;
}): Promise<GoalTest> {
  if (goal?.kind !== "exam") {
    return { kind: "weeklyChallenges", mocksOnly: false };
  }

  const subscribed =
    subscription === undefined ? await findActiveSubscription(userId) : subscription;

  const access = getExamPrepAccess({
    examPrep: getTierExamPrep(subscribed ? "plus" : "free"),
    goal,
  });

  if (access.includesMockExams) {
    return { kind: "mockExams", mocksOnly: true };
  }

  return { kind: "fullReviews", mocksOnly: false };
}

function getTestEvents(kind: PreparationTestKind) {
  switch (kind) {
    case "fullReviews":
      return {
        OR: [
          { kind: "mock" as const },
          { kind: "questions" as const, lessonKind: FULL_REVIEW_LEDGER_KIND },
        ],
      };
    case "mockExams":
      return { kind: "mock" as const };
    case "weeklyChallenges":
      return {
        kind: "checkpoint" as const,
        lessonKind: { in: [CHECKPOINT_LEDGER_KINDS.weekly, WEEKLY_TRICKSTER_LEDGER_KIND] },
      };
    default:
      return kind satisfies never;
  }
}

async function loadTests({
  goalId,
  test,
  userId,
}: {
  goalId: string;
  test: GoalTest;
  userId: string;
}): Promise<{ mocks: MockResult[]; tests: MockResult[] }> {
  const kind = test.kind === "mockExams" && !test.mocksOnly ? "fullReviews" : test.kind;

  const events = await prisma.learningEvent.findMany({
    orderBy: { endedAt: "desc" },
    select: {
      contentIds: kind === "weeklyChallenges",
      correctAnswers: true,
      endedAt: true,
      incorrectAnswers: true,
      kind: true,
      lessonKind: true,
    },
    where: { endedAt: { not: null }, goalId, userId, ...getTestEvents(kind) },
  });

  const toResult = (event: (typeof events)[number]): MockResult[] => {
    const planItemId =
      event.lessonKind === WEEKLY_TRICKSTER_LEDGER_KIND && isJsonObject(event.contentIds)
        ? event.contentIds.planItemId
        : null;

    return event.endedAt
      ? [
          {
            correct: event.correctAnswers,
            endedAt: event.endedAt,
            ...(typeof planItemId === "string" && { planItemId }),
            total: event.correctAnswers + event.incorrectAnswers,
          },
        ]
      : [];
  };

  return {
    mocks: events.filter((event) => event.kind === "mock").flatMap((event) => toResult(event)),
    tests: events.flatMap((event) => toResult(event)),
  };
}

type PreparationGoal = Pick<Goal, "details" | "examBlueprintId" | "kind" | "language">;

async function loadGoalWithTest({
  goal: providedGoal,
  goalId,
  subscription,
  userId,
}: {
  goal?: PreparationGoal;
  goalId: string;
  subscription?: Subscription | null;
  userId: string;
}) {
  const goal =
    providedGoal ??
    (await prisma.goal.findUnique({
      select: { details: true, examBlueprintId: true, kind: true, language: true },
      where: { id: goalId },
    }));

  return { goal, test: await loadGoalTest({ goal, subscription, userId }) };
}

/** The plan, goal and weights a measure reads; a hand-in doesn't change them. */
export async function loadPreparationFacts({
  blueprint,
  goal,
  goalId,
  readPlan = loadGoalPlan,
  savedPlan,
  subscription,
  userId,
}: {
  blueprint?: LearnerExamBlueprint | null;
  /** An already owned row to reuse; this doesn't authorize the read. */
  goal?: PreparationGoal;
  goalId: string;
  readPlan?: PlanReader;
  savedPlan?: Pick<Plan, "graph" | "settings"> | null;
  subscription?: Subscription | null;
  userId: string;
}) {
  const [{ graph, picks, plan, skills: measured, survivorOf }, { goal: measuredGoal, test }] =
    await Promise.all([
      loadMeasuredSkills({ goalId, readPlan, savedPlan }),
      loadGoalWithTest({ goal, goalId, subscription, userId }),
    ]);

  // Read alongside the first measure's evidence, then reused by later ones.
  const weights = loadSkillImportance({
    blueprint,
    goal: measuredGoal,
    graph,
    picks,
    skills: measured,
    survivorOf,
  });

  return { goalId, measured, picks, plan, test, userId, weights };
}

/** The learner's memory, answers and tests, read fresh for each measure. */
export async function readPreparationInputs({
  facts,
  now,
}: {
  facts: Awaited<ReturnType<typeof loadPreparationFacts>>;
  now: Date;
}) {
  const { goalId, measured, picks, plan, test, userId } = facts;
  const evidenceIds = [...new Set(measured.flatMap((skill) => skill.memberSkillIds))];

  const owners = getSkillOwners(
    measured.map((skill) => ({ id: skill.skillId, memberSkillIds: skill.memberSkillIds })),
  );

  const [learnerSkills, firstAnswers, answers, tests, weights] = await Promise.all([
    prisma.learnerSkill.findMany({ where: { skillId: { in: evidenceIds }, userId } }),
    loadFirstAnswers({ skillIds: evidenceIds, userId }),
    loadUnseenAnswers({ owners, skillIds: evidenceIds, userId }),
    loadTests({ goalId, test, userId }),
    facts.weights,
  ]);

  const skills = measured.map((skill) =>
    toPreparationSkill({
      firstAnswers,
      importance: weights.importance,
      learnerSkills,
      now,
      owners,
      skill,
    }),
  );

  const areas = plan.skills
    .filter(
      (node, index) => plan.skills.findIndex((other) => other.areaId === node.areaId) === index,
    )
    .map((node) => ({ areaId: node.areaId, title: node.areaTitle }));

  return {
    answers,
    areas,
    examPart: picks.examSubjects.length > 0,
    mockResults: tests.mocks,
    mocks: tests.tests,
    sectionWeights: weights.sectionWeights,
    skills,
    testKind: test.kind,
  };
}

export async function loadPreparationInputs({
  now,
  ...request
}: Parameters<typeof loadPreparationFacts>[0] & { now: Date }) {
  return readPreparationInputs({ facts: await loadPreparationFacts(request), now });
}
