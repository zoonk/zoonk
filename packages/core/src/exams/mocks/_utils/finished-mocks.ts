import "server-only";
import { type MockExam, db, desc, matching, tables } from "@zoonk/db";
import { MOCK_PROGRESS_SIZE } from "../../view/_utils/mock-progress";
import { type ExamMockSummary } from "../../view/exam-view-contract";
import { getMockMeasure } from "../mock-analysis";
import {
  type MockPurpose,
  type MockResult,
  type MockShape,
  mockConditionsSchema,
  readStoredMockResult,
} from "../mock-contract";
import { HANDED_IN } from "./handed-in-mock";

export const FINISHED_MOCK_COLUMNS = {
  blockId: true,
  conditions: true,
  finishedAt: true,
  id: true,
  result: true,
} as const;

type FinishedMockRow = Pick<MockExam, keyof typeof FINISHED_MOCK_COLUMNS>;

export type FinishedMock = {
  blockId: string | null;
  examQuestions: number | null;
  finishedAt: Date;
  id: string;
  number: number;
  purpose: MockPurpose;
  result: MockResult;
  reused: number;
  shape: MockShape | null;
};

export function readFinishedMock({
  number,
  row,
}: {
  number: number;
  row: FinishedMockRow;
}): FinishedMock | null {
  const result = readStoredMockResult(row.result);
  const conditions = mockConditionsSchema.safeParse(row.conditions).data;

  if (!result || !row.finishedAt) {
    return null;
  }

  return {
    blockId: row.blockId,
    examQuestions: conditions?.examQuestions ?? null,
    finishedAt: row.finishedAt,
    id: row.id,
    number,
    purpose: conditions?.purpose ?? "planned",
    result,
    reused: conditions?.reused ?? 0,
    shape: conditions?.shape ?? null,
  };
}

function getOpenId({ blockId, id, purpose }: Pick<FinishedMock, "blockId" | "id" | "purpose">) {
  if (blockId) {
    return blockId;
  }

  return purpose === "planned" ? null : id;
}

export function toMockSummary(mock: FinishedMock): ExamMockSummary {
  return {
    blockId: getOpenId(mock),
    correct: mock.result.correct,
    examQuestions: mock.examQuestions,
    finishedAt: mock.finishedAt.toISOString(),
    measure: getMockMeasure(mock.result),
    number: mock.number,
    purpose: mock.purpose,
    scoring: mock.result.scoring,
    shape: mock.shape,
    total: mock.result.total,
  };
}

/** The goal's latest finished mocks, newest first: as many as its progress counts. */
export async function findRecentMocks(goalId: string): Promise<FinishedMock[]> {
  /** A concurrent completion must not attach its number to the previous mock's result. */
  const [rows, finished] = await db.transaction(
    async (transaction) => {
      const latest = await transaction.query.mockExams.findMany({
        columns: FINISHED_MOCK_COLUMNS,
        limit: MOCK_PROGRESS_SIZE,
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: { goalId, status: HANDED_IN },
      });

      const total = await transaction.$count(
        tables.mockExams,
        matching.mockExams({ goalId, status: HANDED_IN }),
      );

      return [latest, total] as const;
    },
    { isolationLevel: "repeatable read" },
  );

  return rows.flatMap((row, index) => readFinishedMock({ number: finished - index, row }) ?? []);
}
