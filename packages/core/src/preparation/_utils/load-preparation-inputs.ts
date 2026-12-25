import {
  type Attempt,
  type Filter,
  type LearnerSkill,
  type TransactionClient,
  db,
  jsonAt,
  matching,
  min,
  sql,
  tables,
} from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { FIGHT_LEDGER_KINDS } from "../../checkpoints/_utils/checkpoint-results";
import { loadAnswerPerItem } from "../../learner/_utils/answer-per-item";
import { getSkillOwners } from "../../learner/_utils/goal-skill-graph";
import { toSkillStatus } from "../../learner/_utils/skill-status";
import { isFadingRetrievability } from "../../learner/mastery-state";
import { FULL_REVIEW_LEDGER_KIND } from "../../sessions/_utils/block-events";
import {
  type MockResult,
  type PreparationSkill,
  type PreparationTestKind,
  type UnseenAnswer,
} from "../preparation-math";
import { type MeasuredSkill } from "./load-measured-skills";
import { type GoalTest, loadPreparationFacts } from "./preparation-facts";

const DONT_KNOW = { dontKnow: true };

async function loadUnseenAnswers({
  db: client,
  owners,
  skillIds,
  userId,
}: {
  db: TransactionClient;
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
    tx: client,
    userId,
    where: sql`skill_id = ANY(${sql.param(skillIds)}::uuid[]) AND answer <> ${JSON.stringify(DONT_KNOW)}::jsonb`,
  });

  return firstAnswers.flatMap(({ isCold, skillId, ...answer }) => {
    const ownerSkillId = skillId ? owners.get(skillId) : undefined;
    return isCold && ownerSkillId ? [{ ...answer, skillId: ownerSkillId }] : [];
  });
}

const SHOWING_ANSWER = {
  OR: [
    { itemId: { isNull: true } },
    { fromLesson: true },
    { isCorrect: true, isPlacement: false, studySessionId: { isNotNull: true } },
  ],
} satisfies Filter<"attempts">;

async function loadFirstAnswers({
  db: client,
  skillIds,
  userId,
}: {
  db: TransactionClient;
  skillIds: string[];
  userId: string;
}) {
  const rows = await client
    .select({ first: min(tables.attempts.answeredAt), skillId: tables.attempts.skillId })
    .from(tables.attempts)
    .where(
      matching.attempts({
        ...SHOWING_ANSWER,
        NOT: { RAW: (row) => jsonAt(row.answer).eq(DONT_KNOW) },
        skillId: { in: [...skillIds] },
        userId,
      }),
    )
    .groupBy(tables.attempts.skillId);

  return new Map(
    rows.flatMap(({ first, skillId }): [string, Date][] =>
      skillId && first ? [[skillId, first]] : [],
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

function getTestEvents(kind: PreparationTestKind): Filter<"learningEvents"> {
  switch (kind) {
    case "fullReviews":
      return { OR: [{ kind: "mock" }, { kind: "questions", lessonKind: FULL_REVIEW_LEDGER_KIND }] };
    case "mockExams":
      return { kind: "mock" };
    case "weeklyChallenges":
      return { kind: "checkpoint", lessonKind: { in: [...FIGHT_LEDGER_KINDS] } };
    default:
      return kind satisfies never;
  }
}

async function loadTests({
  db: client,
  goalId,
  test,
  userId,
}: {
  db: TransactionClient;
  goalId: string;
  test: GoalTest;
  userId: string;
}): Promise<{ mocks: MockResult[]; tests: MockResult[] }> {
  const kind = test.kind === "mockExams" && !test.mocksOnly ? "fullReviews" : test.kind;

  const events = await client.query.learningEvents.findMany({
    columns: {
      contentIds: true,
      correctAnswers: true,
      endedAt: true,
      incorrectAnswers: true,
      kind: true,
    },
    orderBy: { endedAt: "desc" },
    where: { endedAt: { isNotNull: true }, goalId, userId, ...getTestEvents(kind) },
  });

  const toResult = (event: (typeof events)[number]): MockResult[] => {
    const planItemId =
      kind === "weeklyChallenges" && isJsonObject(event.contentIds)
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

/** `db` is a transaction when the measure must see that transaction's own answers and credit. */
export async function readPreparationInputs({
  db: client = db,
  facts,
  now,
}: {
  db?: TransactionClient;
  facts: Awaited<ReturnType<typeof loadPreparationFacts>>;
  now: Date;
}) {
  const { goalId, measured, picks, plan, test, userId } = facts;
  const evidenceIds = [...new Set(measured.flatMap((skill) => skill.memberSkillIds))];

  const owners = getSkillOwners(
    measured.map((skill) => ({ id: skill.skillId, memberSkillIds: skill.memberSkillIds })),
  );

  const [learnerSkills, firstAnswers, answers, tests, weights] = await Promise.all([
    client.query.learnerSkills.findMany({ where: { skillId: { in: [...evidenceIds] }, userId } }),
    loadFirstAnswers({ db: client, skillIds: evidenceIds, userId }),
    loadUnseenAnswers({ db: client, owners, skillIds: evidenceIds, userId }),
    loadTests({ db: client, goalId, test, userId }),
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
