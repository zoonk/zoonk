import { type MockResult, type MockVerdict } from "@zoonk/core/exams/mocks/mock-contract";
import { useExtracted } from "next-intl";
import { reachedEveryMinimum, toTestRows } from "./mock-result-test-rows";

/** One sentence on what the number means for the learner's next days, or nothing. */
export function useMockVerdict({
  result,
  verdict,
}: {
  result: MockResult;
  verdict: MockVerdict | null;
}): string | null {
  const t = useExtracted();
  const best = verdict?.strongest;
  const worst = verdict?.weakest;

  const missed = result.points && toTestRows(result.points).find((row) => row.met === false);

  if (missed) {
    const name = result.points?.parts.length ? t("Objective tests together") : t("Objective test");
    return t("You need more points in {test}.", { test: missed.name ?? name });
  }

  const below = result.points?.written?.find((part) => part.standing === "below");

  if (below) {
    return t("You likely need more points in {test}.", { test: below.name });
  }

  if (reachedEveryMinimum(result.points)) {
    return t("You reached every minimum in this mock exam.");
  }

  if (best && worst) {
    return t("Strongest: {best}. Work on: {worst}.", { best, worst });
  }

  if (best) {
    return t({
      description:
        "Under a mock exam's score when only its best subject is named: the words of the first half of “Strongest: {best}. Work on: {worst}.”",
      message: "Strongest: {best}.",
      values: { best },
    });
  }

  return worst
    ? t({
        description:
          "Under a mock exam's score when only the subject to work on is named: the words of the second half of “Strongest: {best}. Work on: {worst}.”",
        message: "Work on: {worst}.",
        values: { worst },
      })
    : null;
}
