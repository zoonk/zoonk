import { describe, expect, it } from "vitest";
import { changesLine, toReviewLines } from "./screen-lines";

describe(toReviewLines, () => {
  it("shows an approver when only which answer is right changes", () => {
    const statement = "A late invoice can be charged a fee.";

    const [flipped] = toReviewLines({
      after: { isTrue: true, statement },
      before: { isTrue: false, statement },
    });

    expect(flipped).toMatchObject({ correct: { after: true, before: false }, role: "answer" });
    expect(flipped && changesLine(flipped)).toBe(true);

    const options = toReviewLines({
      after: { options: [{ isCorrect: true, text: "Today" }], question: "When?" },
      before: { options: [{ isCorrect: false, text: "Today" }], question: "When?" },
    });

    expect(options.map((line) => changesLine(line))).toStrictEqual([false, true]);
  });
});
