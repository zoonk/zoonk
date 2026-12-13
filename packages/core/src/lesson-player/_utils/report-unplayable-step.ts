import { reportFailure } from "@zoonk/utils/logger";

/** Content a learner can't be shown: the step is left out of the lesson. */
export function reportUnplayableStep({
  defect,
  error,
  row,
}: {
  defect: "invalidContent" | "pictureMissing" | "wordOrSentenceMissing";
  error?: unknown;
  row: { id: string; kind: string };
}) {
  reportFailure("Lesson step can't be shown", {
    error,
    key: defect,
    tags: { "step.id": row.id, "step.kind": row.kind },
  });
}
