import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { isJsonObject } from "@zoonk/utils/json";

export type BackgroundPlacementExpected = { covers: boolean };

function placementLabel(covers: boolean | null): string | null {
  if (covers === null) {
    return null;
  }

  return covers ? "offer placement" : "start from scratch";
}

function readCovers(output: string): boolean | null {
  try {
    const parsed: unknown = JSON.parse(output);
    return isJsonObject(parsed) && typeof parsed.covers === "boolean" ? parsed.covers : null;
  } catch {
    return null;
  }
}

export const scoreBackgroundPlacement: TaskScorer<BackgroundPlacementExpected> = ({
  output,
  testCase,
}) => {
  const covers = readCovers(output);
  const expected = testCase.expected?.covers ?? false;

  const classification = {
    expected: placementLabel(expected) ?? "",
    predicted: placementLabel(covers),
  };

  if (covers === expected) {
    return { ...createFixedScore({ conclusion: "None", score: 10 }), classification };
  }

  const conclusion =
    covers === null
      ? "The output has no `covers` verdict."
      : `Expected to ${placementLabel(expected)}, but the verdict would ${placementLabel(covers)}.`;

  return { ...createFixedScore({ conclusion, score: 0 }), classification };
};
