"use client";

import { useExtracted } from "next-intl";
import { type Preparation } from "./use-preparation-parts";

/** What the exam's likely score is read from, or what it still waits for. */
export function useScoreSource({
  components: { mocks },
  estimatedScore,
  estimatesScore,
  writtenProjection: projection,
}: Preparation): string | null {
  const t = useExtracted();
  const count = estimatedScore?.mocks ?? 0;

  if (projection?.objective && projection.objectiveSource === "short") {
    return count > 0
      ? t(
          "{count, plural, one {From your last shorter mock exam} other {From your last # shorter mock exams}}",
          { count },
        )
      : t("From shorter mock exams");
  }

  if (projection?.objective && projection.objectiveSource === "full") {
    return t("From full mock exams");
  }

  if (estimatedScore) {
    // Core counts a mock exam as a review of every topic for a learner without mock exams.
    return mocks.kind === "fullReviews"
      ? t(
          "{count, plural, one {Based on # review of every topic} other {Based on # reviews of every topic}}",
          { count },
        )
      : t(
          "{count, plural, one {Based on your last mock exam} other {Based on your last # mock exams}}",
          { count },
        );
  }

  return estimatesScore !== false && mocks.kind === "mockExams" && mocks.taken > 0
    ? t("Answer more mock exam questions across subjects to get an estimated score.")
    : null;
}
