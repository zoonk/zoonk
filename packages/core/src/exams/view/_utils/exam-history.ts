import "server-only";
import { countRows, prisma } from "@zoonk/db";
import { type SubjectLabel } from "../../_utils/subject-labels";
import { FINISHED_MOCK, readFinishedMock, toMockSummary } from "../../mocks/_utils/finished-mocks";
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
  const [rows, total, calibration] =
    await /** A completion between reads must not shift numbers or add unseen calibration. */
    prisma.transaction(
      (transaction) =>
        Promise.all([
          transaction.orm.public.MockExam.where(HANDED_IN)
            .where({ goalId })
            .orderBy([(mock) => mock.createdAt.desc(), (mock) => mock.id.desc()])
            .limit(MOCK_PROGRESS_SIZE)
            .select(...FINISHED_MOCK)
            .all(),
          countRows(transaction.orm.public.MockExam.where(HANDED_IN).where({ goalId })),
          loadExamCalibration({ goalId, transaction }),
        ]),
      { isolationLevel: "RepeatableRead" },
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
