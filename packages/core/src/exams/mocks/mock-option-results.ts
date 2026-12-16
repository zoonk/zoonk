import { type MockOptionView, type MockShape } from "./mock-contract";

const PERCENT = 100;

type Score = { correct: number; points?: { asked: number; earned: number } | null; total: number };

type SatMock = { result: Score & { areas: (Score & { name: string })[] }; shape: MockShape | null };

function toPercent({ part, whole }: { part: number; whole: number }): number {
  return Math.round(Math.min(1, Math.max(0, part / whole)) * PERCENT);
}

/** In the exam's points where it's scored in them, so a wrong answer's penalty counts; in right answers otherwise. */
function scorePercent({ correct, points, total }: Score): number | null {
  if (points && points.asked > 0) {
    return toPercent({ part: points.earned, whole: points.asked });
  }

  return total > 0 ? toPercent({ part: correct, whole: total }) : null;
}

/**
 * How the learner last did on what an option asks, from `mocks` newest first: a test's or a day's
 * from the latest sitting of it, a subject's from the latest mock that asked the whole subject
 * (its own, a test's or the exam's). A mock the plan scheduled asks only part of each, so it
 * counts for none.
 */
export function getOptionLastPercent({
  mocks,
  option,
}: {
  mocks: readonly SatMock[];
  option: Pick<MockOptionView, "area" | "day" | "kind"> & { areas: readonly string[] };
}): number | undefined {
  const subject = option.areas[0] ?? option.area;

  const scores = mocks.flatMap<Score>(({ result, shape }) => {
    if (!shape) {
      return [];
    }

    if (option.kind === "area") {
      return result.areas.filter((area) => area.name === subject);
    }

    return shape.kind === option.kind && shape.day === option.day ? [result] : [];
  });

  return (
    scores.map((score) => scorePercent(score)).find((percent) => percent !== null) ?? undefined
  );
}
