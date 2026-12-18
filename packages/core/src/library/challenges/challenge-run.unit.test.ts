import {
  CHALLENGE_STRONG_PATH,
  CHALLENGE_WEAK_PATH,
  challengeCaseFixture,
} from "@zoonk/testing/fixtures/challenge-contents";
import { describe, expect, it } from "vitest";
import { gradeChallengePath } from "./challenge-run";

const content = challengeCaseFixture();

describe(gradeChallengePath, () => {
  it("scores strong decisions as right and ends at their outcome", () => {
    const result = gradeChallengePath(content, CHALLENGE_STRONG_PATH);

    expect(result?.score).toBe(1);
    expect(result?.isCorrect).toBe(true);
    expect(result?.ending.id).toBe("shipped");
  });

  it("scores weak decisions as missed, but the case still ends", () => {
    const result = gradeChallengePath(content, CHALLENGE_WEAK_PATH);

    expect(result?.score).toBe(0);
    expect(result?.isCorrect).toBe(false);
    expect(result?.ending.id).toBe("too-early");
  });

  it("gives half credit for fair decisions and counts half as right", () => {
    const result = gradeChallengePath(content, ["ask-sample", "explain-p", "wait-more"]);

    expect(result?.score).toBe(0.5);
    expect(result?.isCorrect).toBe(true);
  });

  it("returns null for a path that hasn't ended or isn't in the case", () => {
    expect(gradeChallengePath(content, ["keep-testing"])).toBeNull();
    expect(gradeChallengePath(content, ["ship", "keep-testing"])).toBeNull();
  });
});
