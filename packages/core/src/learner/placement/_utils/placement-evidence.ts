import "server-only";
import { type ItemFormat, type TransactionClient, asc, db, matching, sql, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { readDatabaseFacts } from "../../../_utils/read-database-facts";
import { type PlacementEvidence } from "../placement-beliefs";
import {
  COVERAGE_ANSWER_FILTER,
  COVERAGE_ANSWER_SQL,
  SITTING_ANSWER_FILTER,
  SITTING_ANSWER_SQL,
  isPlacementAnswer,
} from "./placement-answers";

const MAX_EVIDENCE = 1000;

const ATTEMPT_EVIDENCE_SELECT = {
  columns: {
    answer: true,
    answeredAt: true,
    durationMs: true,
    focusTestId: true,
    fromLesson: true,
    id: true,
    isCorrect: true,
    isPlacement: true,
    itemId: true,
    localDate: true,
    mockExamId: true,
    skillId: true,
    studySessionId: true,
  },
  with: { item: { columns: { content: true, format: true } } },
} as const;

type AttemptRow = {
  answer: unknown;
  id: string;
  answeredAt: Date;
  durationMs: number;
  focusTestId: string | null;
  fromLesson: boolean;
  isCorrect: boolean;
  isPlacement: boolean;
  item: { content: unknown; format: ItemFormat } | null;
  itemId: string | null;
  localDate: Date;
  mockExamId: string | null;
  skillId: string | null;
  studySessionId: string | null;
};

function getOutcome(
  attempt: Pick<AttemptRow, "answer" | "isCorrect">,
): PlacementEvidence["outcome"] {
  if (attempt.isCorrect) {
    return "correct";
  }

  return isJsonObject(attempt.answer) && attempt.answer.dontKnow === true ? "dontKnow" : "wrong";
}

export function toPlacementEvidence(attempt: AttemptRow): PlacementEvidence | null {
  if (!attempt.skillId) {
    return null;
  }

  return {
    content: attempt.item?.content,
    format: attempt.item?.format ?? "multipleChoice",
    itemId: attempt.itemId,
    localDate: attempt.localDate,
    outcome: getOutcome(attempt),
    skillId: attempt.skillId,
  };
}

export type TestSkillAnswers = {
  answered: number;
  dontKnow: number;
  right: number;
  sittingAnswers: number;
  skillId: string;
};

async function loadTestSkills({
  sittingId,
  skillIds,
  tx,
  userId,
}: {
  sittingId: string | null;
  skillIds: string[];
  tx: TransactionClient;
  userId: string;
}): Promise<TestSkillAnswers[]> {
  return tx
    .execute<TestSkillAnswers>(sql`
    SELECT skill_id AS "skillId", COUNT(*)::int AS answered,
      COUNT(*) FILTER (WHERE is_correct)::int AS right,
      COUNT(*) FILTER (WHERE answer @> '{"dontKnow":true}'::jsonb)::int AS "dontKnow",
      COUNT(*) FILTER (WHERE ${SITTING_ANSWER_SQL} AND focus_test_id = ${sittingId}::uuid)::int AS "sittingAnswers"
    FROM attempts
    WHERE user_id = ${userId}::uuid AND skill_id = ANY(${sql.param(skillIds)}::uuid[])
      AND ${COVERAGE_ANSWER_SQL}
    GROUP BY skill_id
  `)
    .then(({ rows }) => rows);
}

export async function loadSeenPlacementItems({
  itemIds,
  tx = db,
  userId,
}: {
  itemIds: string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<Set<string | null>> {
  const answered = await tx
    .selectDistinct({ itemId: tables.attempts.itemId })
    .from(tables.attempts)
    .where(matching.attempts({ itemId: { in: [...itemIds] }, userId }));

  return new Set(answered.map((attempt) => attempt.itemId));
}

export function loadCourseAnswers(attemptId: string, userId: string, tx: TransactionClient) {
  return tx.query.attempts.findMany({
    ...ATTEMPT_EVIDENCE_SELECT,
    orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
    where: { ...SITTING_ANSWER_FILTER, focusTestId: attemptId, userId },
  });
}

/** Returns evidence oldest first. */
export async function loadEvidence({
  attemptId,
  skillIds,
  sittingId = null,
  tx = db,
  userId,
}: {
  attemptId?: string;
  skillIds: string[];
  sittingId?: string | null;
  tx?: TransactionClient;
  userId: string;
}) {
  const [attempts, testSkills, sittingAnswers, testAnswers, courseAnswers] =
    await readDatabaseFacts(
      tx,
      () =>
        tx.query.attempts.findMany({
          ...ATTEMPT_EVIDENCE_SELECT,
          limit: MAX_EVIDENCE,
          orderBy: { answeredAt: "desc" },
          where: { skillId: { in: [...skillIds] }, userId },
        }),
      () => loadTestSkills({ sittingId, skillIds, tx, userId }),
      () =>
        sittingId
          ? tx.query.attempts.findMany({
              columns: { answer: true, isCorrect: true },
              orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
              where: { focusTestId: sittingId, ...SITTING_ANSWER_FILTER, userId },
            })
          : [],
      () =>
        tx.query.attempts.findMany({
          ...ATTEMPT_EVIDENCE_SELECT,
          where: { ...COVERAGE_ANSWER_FILTER, skillId: { in: [...skillIds] }, userId },
        }),
      () =>
        attemptId
          ? tx.query.attempts.findMany({
              ...ATTEMPT_EVIDENCE_SELECT,
              where: { ...SITTING_ANSWER_FILTER, focusTestId: attemptId, userId },
            })
          : [],
    );

  const chronological = [
    ...new Map(
      [...attempts, ...testAnswers, ...courseAnswers].map((row) => [row.id, row]),
    ).values(),
  ].toSorted((a, b) => a.answeredAt.getTime() - b.answeredAt.getTime() || a.id.localeCompare(b.id));

  const evidence: PlacementEvidence[] = [];
  const placementAnswers: PlacementEvidence[] = [];
  const confirmationAnswers: PlacementEvidence[] = [];

  for (const attempt of chronological) {
    const answer = toPlacementEvidence(attempt);

    if (answer) {
      evidence.push(answer);

      const answerData = isJsonObject(attempt.answer) ? attempt.answer : {};

      if (
        attempt.itemId !== null &&
        !attempt.fromLesson &&
        attempt.mockExamId === null &&
        !("practiceMistakeId" in answerData) &&
        answerData.courseSearch !== true
      ) {
        confirmationAnswers.push(answer);

        if (isPlacementAnswer(attempt)) {
          placementAnswers.push(answer);
        }
      }
    }
  }

  return {
    attempts: chronological,
    confirmationAnswers,
    evidence,
    placementAnswers,
    seenItemIds: new Set(chronological.map((attempt) => attempt.itemId)),
    sittingOutcomes: sittingAnswers.map((attempt) => getOutcome(attempt)),
    testSkills,
  };
}
