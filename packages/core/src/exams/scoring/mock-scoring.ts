import { type PartialCreditRule } from "@zoonk/ai/tasks/research/partial-credit";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { namesMatch } from "../_utils/name-match";
import { type MockResult, type MockScoring } from "../mocks/mock-contract";
import { type MockLeftOut, type MockScoreNotes, type MockTotal } from "../mocks/mock-view-contract";
import {
  type ScoreScale,
  getExamScale,
  getScoreScale,
  isEnemExam,
  toScaleScore,
} from "./exam-scales";

type ExamNames = {
  blueprint: { identityKey: string; name: string } | null;
  goal: { title: string } | null;
};

export function getMockScoring({
  blueprint,
  goal,
  structure,
}: ExamNames & { structure: ExamStructure | null }): MockScoring {
  const method = structure?.mock?.scoring.method;
  const isEnem = isEnemExam({ blueprint, goal }) && !getExamScale({ blueprint, goal });

  if (method === "itemResponseTheory" && isEnem) {
    return "irt";
  }

  return method === "wrongCancelsRight" ? "net" : "raw";
}

export function getWrongPenalty(structure: ExamStructure | null): number {
  const scoring = structure?.mock?.scoring;

  if (scoring?.method !== "wrongCancelsRight") {
    return 0;
  }

  return scoring.wrongPenalty ?? 1;
}

export function getPartialCredit(structure: ExamStructure | null): PartialCreditRule {
  const stated = structure?.formats.find(
    (format) => format.kind === "multipleChoice" && format.partialCredit,
  );

  return stated?.partialCredit ?? "allOrNothing";
}

const OWN_WAY_METHODS = new Set(["itemResponseTheory", "other", "scaled"]);

/** Formats a mock couldn't ask still count through its points' projection, so they don't block it. */
const PROJECTED_LEFT_OUT = new Set<MockLeftOut["part"]>(["numeric", "shortAnswer"]);

const POINTS_TOLERANCE = 1e-6;

function sumOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}

function getObjectivePoints(points: NonNullable<MockResult["points"]>): number | null {
  if (points.projected !== null) {
    return points.written?.length ? Math.round(points.projected) : points.projected;
  }

  return points.max !== null && Math.abs(points.asked - points.max) < POINTS_TOLERANCE
    ? points.earned
    : null;
}

function isQualifying({ name, structure }: { name: string; structure: ExamStructure | null }) {
  return (structure?.mock?.scoring.parts ?? []).some(
    (part) => part.qualifying && namesMatch(part.name, name),
  );
}

type ExamTotal = MockTotal & { combined: boolean };

export function getExamTotal({
  leftOut,
  result,
  structure,
  wholeExam,
}: {
  leftOut: readonly MockLeftOut[];
  result: MockResult | null;
  structure: ExamStructure | null;
  wholeExam: boolean;
}): ExamTotal | null {
  const weighted = (structure?.mock?.scoring.finalShares?.length ?? 0) > 1;

  if (
    !result ||
    !wholeExam ||
    weighted ||
    leftOut.some((part) => !PROJECTED_LEFT_OUT.has(part.part))
  ) {
    return null;
  }

  const { points } = result;

  if (!points) {
    return result.total > 0
      ? { combined: false, high: result.correct, low: result.correct, max: result.total }
      : null;
  }

  const objective = getObjectivePoints(points);

  const written = (points.written ?? []).filter(
    (part) => !isQualifying({ name: part.name, structure }),
  );

  const writtenPoints = written.flatMap(({ decimals = 0, max, range }) => {
    if (max === null || !range) {
      return [];
    }

    const unit = 10 ** decimals;

    return [
      { high: Math.round(range.high * unit) / unit, low: Math.round(range.low * unit) / unit, max },
    ];
  });

  if (objective === null || points.max === null || writtenPoints.length < written.length) {
    return null;
  }

  const max = points.max + sumOf(writtenPoints.map((part) => part.max));

  return max > 0
    ? {
        combined:
          written.length > 0 && !structure?.mock?.scoring.parts?.some((part) => part.qualifying),
        high: objective + sumOf(writtenPoints.map((part) => part.high)),
        low: objective + sumOf(writtenPoints.map((part) => part.low)),
        max,
      }
    : null;
}

function getCounts({
  marked,
  scale,
}: {
  marked: boolean;
  scale: ScoreScale | null;
}): MockScoreNotes["counts"] {
  if (!marked) {
    return "rightAnswers";
  }

  return scale ? "rawPoints" : "points";
}

export function getScoreNotes({
  blueprint,
  goal,
  marked,
  scoring,
  total,
  year,
  structure,
}: ExamNames & {
  marked: boolean;
  scoring: MockScoring;
  total: ExamTotal | null;
  year: number | null;
  structure: ExamStructure | null;
}): MockScoreNotes {
  const notice = structure?.mock?.scoring;
  const ownWay = scoring === "raw" && OWN_WAY_METHODS.has(notice?.method ?? "raw");
  const scale = scoring === "irt" ? null : getScoreScale({ blueprint, goal, structure });

  return {
    ...(total?.combined && { total: { high: total.high, low: total.low, max: total.max } }),
    counts: getCounts({ marked, scale }),
    noticeScoring: ownWay && notice?.description && !scale ? notice.description : null,
    relative: notice?.relative === true,
    scale: scale && {
      max: scale.max,
      min: scale.min,
      name: scale.name,
      passScore: scale.passScore,
      ...toScaleScore({ scale, total, year }),
    },
  };
}

export function isNetScored(structure: Partial<Pick<ExamStructure, "mock">> | null): boolean {
  return structure?.mock?.scoring.method === "wrongCancelsRight";
}
