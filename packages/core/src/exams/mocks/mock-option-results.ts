import { getMockPercent } from "../view/_utils/mock-progress";
import { type MockOptionView, type MockShape } from "./mock-contract";

const PERCENT = 100;

type SatMock = { result: Parameters<typeof getMockPercent>[0]; shape: MockShape | null };

/**
 * How the learner last did on an option, from `mocks` newest first: on its latest sitting. A written
 * test has no questions and no points, since its grade comes outside its result, so it has none.
 */
export function getOptionLastPercent({
  mocks,
  option,
}: {
  mocks: readonly SatMock[];
  option: Pick<MockOptionView, "area" | "day" | "kind">;
}): number | undefined {
  const last = mocks.find(
    ({ shape }) =>
      shape?.kind === option.kind && shape.day === option.day && shape.area === option.area,
  );

  if (!last) {
    return undefined;
  }

  const { result } = last;
  const scored = result.total > 0 || (result.points?.asked ?? 0) > 0;

  return scored ? Math.min(PERCENT, Math.max(0, getMockPercent(result))) : undefined;
}
