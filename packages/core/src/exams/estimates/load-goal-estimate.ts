import "server-only";
import { type ExamBlueprint, type Goal, jsonAt, prisma, queryRows, sql } from "@zoonk/db";
import { examReportsSql } from "@zoonk/db/anonymous-records";
import { isJsonObject } from "@zoonk/utils/json";
import {
  type EstimatedScore,
  type RecentMockEvidence,
  canEstimateScore,
  countRecentQuestions,
  estimateScoreRange,
} from "../../preparation/estimated-score";
import { type MockResult as LedgerMock, RECENT_MOCKS } from "../../preparation/preparation-math";
import { HANDED_IN } from "../mocks/_utils/handed-in-mock";
import {
  mockConditionsSchema,
  mockShapeSchema,
  readStoredMockResult,
} from "../mocks/mock-contract";
import { pointsToPercent } from "../results/exam-result-contract";
import {
  type ExamScale,
  getExamScale,
  percentToExamScale,
  roundToExamScale,
} from "../scoring/exam-scales";
import {
  type ReportedResult,
  calibrateRange,
  estimateIrtRange,
  getEstimateCalibration,
  weighByPoints,
} from "./score-estimate";

const CALIBRATION_REPORTS = 200;
const MAX_PERCENT = 100;

function toPercent(value: number): number {
  return Math.min(MAX_PERCENT, Math.max(0, Math.round(value)));
}

type ReportRow = {
  estimateHigh: number | null;
  estimateLow: number | null;
  maxScore: number | null;
  scale: string | null;
  score: number | null;
};

function toReportedResult(row: ReportRow): ReportedResult[] {
  if (row.score === null || row.estimateLow === null || row.estimateHigh === null) {
    return [];
  }

  if (row.scale !== "points") {
    return [{ estimateHigh: row.estimateHigh, estimateLow: row.estimateLow, official: row.score }];
  }

  if (!row.maxScore) {
    return [];
  }

  const { maxScore } = row;

  return [
    {
      estimateHigh: pointsToPercent({ maxScore, points: row.estimateHigh }),
      estimateLow: pointsToPercent({ maxScore, points: row.estimateLow }),
      official: pointsToPercent({ maxScore, points: row.score }),
    },
  ];
}

async function loadReports({
  examBlueprintId,
  scale,
}: {
  examBlueprintId: string | null;
  scale: EstimatedScore["scale"];
}): Promise<ReportedResult[]> {
  if (!examBlueprintId) {
    return [];
  }

  const scales = scale === "percent" ? ["percent", "points"] : [scale];

  const rows = await queryRows(
    sql`
    SELECT score, scale, max_score AS "maxScore", estimate_low AS "estimateLow",
      estimate_high AS "estimateHigh"
    FROM ${examReportsSql(examBlueprintId)} r
    WHERE scale = ANY(${scales}::text[])
    ORDER BY reported_at DESC
    LIMIT ${CALIBRATION_REPORTS}`,
    {
      estimateHigh: "pg/float8@1",
      estimateLow: "pg/float8@1",
      maxScore: { codecId: "pg/float8@1", nullable: true },
      scale: "pg/text@1",
      score: "pg/float8@1",
    },
  );

  return rows.flatMap((row) => toReportedResult(row));
}

async function loadExamScale(
  goal: Pick<Goal, "examBlueprintId" | "title">,
  knownBlueprint: Pick<ExamBlueprint, "identityKey" | "name"> | null | undefined,
): Promise<ExamScale | null> {
  const blueprint =
    knownBlueprint === undefined && goal.examBlueprintId
      ? await prisma.orm.public.ExamBlueprint.where({ id: goal.examBlueprintId })
          .select("identityKey", "name")
          .first()
      : (knownBlueprint ?? null);

  return getExamScale({ blueprint, goal });
}

function loadRecentMocks(goalId: string, completeObjective: boolean) {
  return prisma.orm.public.MockExam.where(HANDED_IN)
    .where({ goalId })
    .where((mock, { fns }) =>
      fns.raw`jsonb_typeof(${mock.result} #> '{total}') = 'number' AND (${mock.result} #> '{total}') > '0'::jsonb`.returns(
        "pg/bool@1",
      ),
    )
    .with(
      (query) =>
        completeObjective &&
        query.where((mock, tools) => jsonAt(tools, mock.conditions, ["fullLength"]).eq(true)),
    )
    .orderBy((mock) => mock.finishedAt.desc())
    .limit(RECENT_MOCKS)
    .select("conditions", "finishedAt", "result")
    .all();
}

type RecentMock = Awaited<ReturnType<typeof loadRecentMocks>>[number];

function getIrtAbilities(mocks: readonly RecentMock[]) {
  return mocks.flatMap((mock) => {
    const irt = readStoredMockResult(mock.result)?.irt;
    return irt ? [{ se: irt.se, theta: irt.theta }] : [];
  });
}

function toScoredMocks(mocks: readonly RecentMock[]) {
  return mocks.flatMap(({ finishedAt, result }) => {
    const parsed = readStoredMockResult(result);

    return finishedAt && parsed
      ? [
          {
            correct: parsed.correct,
            endedAt: finishedAt,
            points: parsed.points ?? null,
            total: parsed.total,
          },
        ]
      : [];
  });
}

function countMockQuestions(result: unknown): number {
  return isJsonObject(result) && typeof result.total === "number" ? result.total : 0;
}

function readMockShape(conditions: unknown) {
  return mockShapeSchema.safeParse(isJsonObject(conditions) ? conditions.shape : null).data ?? null;
}

function getRecentMockEvidence({
  examPart,
  ledgerMocks,
  mocks,
}: {
  examPart: boolean;
  ledgerMocks: readonly LedgerMock[];
  mocks: readonly RecentMock[];
}): RecentMockEvidence {
  const sitting = mocks.reduce((sum, mock) => sum + countMockQuestions(mock.result), 0);

  return {
    questions: Math.max(sitting, countRecentQuestions(ledgerMocks)),
    subjectOnly:
      examPart ||
      (mocks.length > 0 && mocks.every((mock) => readMockShape(mock.conditions)?.kind === "area")),
  };
}

/** `examPart`: the goal prepares only some of the exam's subjects, so no mock speaks for the whole exam's score. */
export async function loadGoalScoreEvidence({
  blueprint,
  completeObjective = false,
  examPart,
  goal,
  ledgerMocks,
}: {
  blueprint?: Pick<ExamBlueprint, "identityKey" | "name"> | null;
  completeObjective?: boolean;
  examPart: boolean;
  goal: Pick<Goal, "examBlueprintId" | "id" | "title">;
  ledgerMocks: readonly LedgerMock[];
}) {
  const recent = await loadRecentMocks(goal.id, completeObjective);

  const mocks = completeObjective
    ? recent.filter((mock) => {
        const conditions = mockConditionsSchema.safeParse(mock.conditions).data;
        const points = readStoredMockResult(mock.result)?.points;

        return (
          conditions &&
          conditions.examQuestions === null &&
          !conditions.unpicked?.length &&
          (!points?.max || points.asked === points.max)
        );
      })
    : recent;

  if (!canEstimateScore(getRecentMockEvidence({ examPart, ledgerMocks, mocks }))) {
    return null;
  }

  const examScale = await loadExamScale(goal, blueprint);

  const estimate = await estimateFromMocks({
    examBlueprintId: goal.examBlueprintId,
    examScale,
    ledgerMocks,
    mocks,
  });

  const short =
    mocks.length > 0 &&
    mocks.every(
      ({ conditions }) =>
        isJsonObject(conditions) &&
        conditions.fullLength === false &&
        readMockShape(conditions)?.kind !== "area",
    );

  return estimate && { estimate, short };
}

async function estimateFromMocks({
  examBlueprintId,
  examScale,
  ledgerMocks,
  mocks,
}: {
  examBlueprintId: string | null;
  examScale: ExamScale | null;
  ledgerMocks: readonly LedgerMock[];
  mocks: readonly RecentMock[];
}): Promise<EstimatedScore | null> {
  const abilities = examScale ? [] : getIrtAbilities(mocks);
  const scale: EstimatedScore["scale"] = examScale ?? (abilities.length > 0 ? "irt" : "percent");
  const reports = await loadReports({ examBlueprintId, scale });
  const calibration = getEstimateCalibration(reports);

  if (scale === "irt") {
    const range = estimateIrtRange({ abilities, calibration });

    return range
      ? { ...range, calibrated: calibration !== null, mocks: abilities.length, scale }
      : null;
  }

  const scored = toScoredMocks(mocks);

  const percent = estimateScoreRange(
    weighByPoints(scored) ?? (ledgerMocks.length > 0 ? ledgerMocks : scored),
  );

  if (!percent) {
    return null;
  }

  if (scale === "percent") {
    const range = calibrateRange({ calibration, range: percent, round: toPercent });
    return { ...percent, ...range, calibrated: calibration !== null };
  }

  const range = calibrateRange({
    calibration,
    range: percentToExamScale({ range: percent, scale }),
    round: (value) => roundToExamScale({ scale, value }),
  });

  return { ...percent, ...range, calibrated: calibration !== null, scale };
}
