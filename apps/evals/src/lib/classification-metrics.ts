import { type ClassificationOutcome } from "./types";

type LabelAccuracy = { label: string; correct: number; total: number };

export type ClassificationSummary = { accuracy: number; perLabel: LabelAccuracy[] };

function getLabelAccuracy({
  label,
  outcomes,
}: {
  label: string;
  outcomes: ClassificationOutcome[];
}): LabelAccuracy {
  const cases = outcomes.filter((outcome) => outcome.expected === label);

  return {
    correct: cases.filter((outcome) => outcome.predicted === label).length,
    label,
    total: cases.length,
  };
}

export function summarizeClassification(
  outcomes: ClassificationOutcome[],
): ClassificationSummary | null {
  if (outcomes.length === 0) {
    return null;
  }

  const expectedLabels = [...new Set(outcomes.map((outcome) => outcome.expected))].toSorted();

  const correct = outcomes.filter((outcome) => outcome.predicted === outcome.expected).length;

  return {
    accuracy: correct / outcomes.length,
    perLabel: expectedLabels.map((label) => getLabelAccuracy({ label, outcomes })),
  };
}
