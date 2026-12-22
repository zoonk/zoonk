import { describe, expect, it } from "vitest";
import { changesLine, readScreen } from "./screen-lines";

describe(readScreen, () => {
  it("shows an approver when only which answer is right changes", () => {
    const statement = "A late invoice can be charged a fee.";

    const {
      lines: [flipped],
    } = readScreen({ after: { isTrue: true, statement }, before: { isTrue: false, statement } });

    expect(flipped).toMatchObject({ correct: { after: true, before: false }, role: "answer" });
    expect(flipped && changesLine(flipped)).toBe(true);

    const { lines } = readScreen({
      after: { options: [{ isCorrect: true, text: "Today" }], question: "When?" },
      before: { options: [{ isCorrect: false, text: "Today" }], question: "When?" },
    });

    expect(lines.map((line) => changesLine(line))).toStrictEqual([false, true]);
  });

  it("says when something no line tells changes, even beside a line that does", () => {
    const before = { fields: { max: 5, showsGrid: false }, question: "How many?" };
    const after = { fields: { max: 5, showsGrid: true }, question: "How many days?" };

    expect(readScreen({ after, before }).hasUnseen).toBe(true);
    expect(readScreen({ after, before: null }).hasUnseen).toBe(true);
    expect(readScreen({ after: { ...before, question: "When?" }, before }).hasUnseen).toBe(false);
  });
});
