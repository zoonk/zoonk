import { describe, expect, it } from "vitest";
import { listSeedPersonas } from "../../../db/src/prisma/seed/learners/seed-personas";
import { getSeedAnswerEvidence } from "../../../db/src/prisma/seed/learners/write-learning";
import { getStudyAnswerEvidence } from "../sessions/_utils/record-study-answer";

const FRIDAY = new Date("2026-10-16T20:52:12Z");

describe("seeded answers", () => {
  it("carry the evidence core's study answers give a placement or a review question", () => {
    const drift = listSeedPersonas({ now: FRIDAY }).flatMap(({ attempts, key }) =>
      attempts.flatMap((attempt) => {
        const seeded = getSeedAnswerEvidence(attempts, attempt);
        const review = attempt.item && seeded !== "replay";

        return review &&
          seeded !== getStudyAnswerEvidence({ blank: false, placement: Boolean(attempt.placement) })
          ? [`${key}: ${attempt.key}`]
          : [];
      }),
    );

    expect(drift).toStrictEqual([]);
  });
});
