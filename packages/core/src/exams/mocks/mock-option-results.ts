import { getMockPercent } from "../view/_utils/mock-progress";
import { type MockOptionView, type MockResult, type MockShape } from "./mock-contract";

const PERCENT = 100;

type AreaScore = Pick<MockResult["areas"][number], "correct" | "name" | "points" | "total">;

type SatMock = {
  result: Parameters<typeof getMockPercent>[0] & { areas: AreaScore[] };
  shape: MockShape | null;
};

type Option = Pick<MockOptionView, "area" | "day" | "kind" | "questions"> & {
  areas: readonly string[];
};

function clampPercent(percent: number): number {
  return Math.min(PERCENT, Math.max(0, percent));
}

/** A written test has no questions and no points: its grade comes outside its result. */
function sittingPercent({ result }: SatMock): number | null {
  const scored = result.total > 0 || (result.points?.asked ?? 0) > 0;
  return scored ? clampPercent(getMockPercent(result)) : null;
}

/** A subject's share of another mock, only when that mock asked the whole subject under one name. */
function subjectPercent({ option, result }: { option: Option; result: SatMock["result"] }) {
  const subject = option.areas[0] ?? option.area;
  const areas = result.areas.filter((area) => area.name === subject);
  const [area] = areas;

  if (!area || areas.length > 1 || area.total !== option.questions) {
    return null;
  }

  const { asked, earned } = area.points ?? { asked: area.total, earned: area.correct };
  return asked > 0 ? clampPercent(Math.round((earned / asked) * PERCENT)) : null;
}

/**
 * How the learner last did on an option, from `mocks` newest first: on its latest sitting, or for a
 * subject on a later test or day that asked the whole subject. A mock the plan scheduled asks only
 * part of each, so it counts for none.
 */
export function getOptionLastPercent({
  mocks,
  option,
}: {
  mocks: readonly SatMock[];
  option: Option;
}): number | undefined {
  const percents = mocks.map((mock) => {
    const { shape } = mock;

    if (!shape) {
      return null;
    }

    if (shape.kind === option.kind && shape.day === option.day && shape.area === option.area) {
      return sittingPercent(mock);
    }

    return option.kind === "area" ? subjectPercent({ option, result: mock.result }) : null;
  });

  return percents.find((percent) => percent !== null) ?? undefined;
}
