import "server-only";
import { db, desc, matching, tables } from "@zoonk/db";
import { type SubjectLabel } from "../../_utils/subject-labels";
import {
  FINISHED_MOCK_COLUMNS,
  readFinishedMock,
  toMockSummary,
} from "../../mocks/_utils/finished-mocks";
import { HANDED_IN } from "../../mocks/_utils/handed-in-mock";
import { type MockResult } from "../../mocks/mock-contract";
import { nameMockResult, nameMockShape } from "../../mocks/mock-result-names";
import { getCalibrationAdvice } from "../../scoring/net-score";
import { type ExamMockProgress, type ExamMockSummary } from "../exam-view-contract";
import { loadExamCalibration } from "./exam-calibration";
import { MOCK_PROGRESS_SIZE, getMockProgress } from "./mock-progress";

const HISTORY_SIZE = 10;

export async function loadExamHistory({
  goalId,
  nameOf = (name) => name,
}: {
  goalId: string;
  nameOf?: SubjectLabel;
}): Promise<{
  calibration: MockResult["calibration"];
  mocks: ExamMockSummary[];
  progress: ExamMockProgress | null;
}> {
  // A completion between reads must not shift numbers or add unseen calibration.
  const [rows, total, calibration] = await db.transaction(
    (transaction) =>
      Promise.all([
        transaction.query.mockExams.findMany({
          columns: FINISHED_MOCK_COLUMNS,
          limit: MOCK_PROGRESS_SIZE,
          orderBy: (row) => [desc(row.createdAt), desc(row.id)],
          where: { goalId, status: HANDED_IN },
        }),
        transaction.$count(tables.mockExams, matching.mockExams({ goalId, status: HANDED_IN })),
        loadExamCalibration({ goalId, transaction }),
      ]),
    { isolationLevel: "repeatable read" },
  );

  const older = total - rows.length;

  const finished = rows
    .toReversed()
    .flatMap((row, index) => readFinishedMock({ number: older + index + 1, row }) ?? []);

  const mocks = finished
    .map((mock) => toMockSummary({ ...mock, shape: nameMockShape(mock.shape, nameOf) }))
    .toReversed()
    .slice(0, HISTORY_SIZE);

  return {
    calibration: calibration ? { ...calibration, advice: getCalibrationAdvice(calibration) } : null,
    mocks,
    progress: getMockProgress(
      finished.map((mock) => ({
        ...mock,
        result: nameMockResult({ nameOf, result: mock.result }).result,
      })),
    ),
  };
}
