import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { isJsonObject } from "@zoonk/utils/json";

export type PractitionerAudienceExpected = { practitioner: boolean };

function audienceLabel(practitioner: boolean | null): string | null {
  if (practitioner === null) {
    return null;
  }

  return practitioner ? "practitioner lessons" : "general lessons";
}

function readPractitioner(output: string): boolean | null {
  try {
    const parsed: unknown = JSON.parse(output);

    return isJsonObject(parsed) && typeof parsed.practitioner === "boolean"
      ? parsed.practitioner
      : null;
  } catch {
    return null;
  }
}

export const scorePractitionerAudience: TaskScorer<PractitionerAudienceExpected> = ({
  output,
  testCase,
}) => {
  const practitioner = readPractitioner(output);
  const expected = testCase.expected?.practitioner ?? false;

  const classification = {
    expected: audienceLabel(expected) ?? "",
    predicted: audienceLabel(practitioner),
  };

  if (practitioner === expected) {
    return { ...createFixedScore({ conclusion: "None", score: 10 }), classification };
  }

  const conclusion =
    practitioner === null
      ? "The output has no `practitioner` verdict."
      : `Expected ${audienceLabel(expected)}, but the verdict gives ${audienceLabel(practitioner)}.`;

  return { ...createFixedScore({ conclusion, score: 0 }), classification };
};
