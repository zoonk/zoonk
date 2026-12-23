import { describe, expect, it } from "vitest";
import { changesLine, readScreen, readScreenTexts } from "./screen-lines";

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

  it("never takes how to draw a picture for words a learner reads", () => {
    const image = { alt: "A finished garden", prompt: "A garden at dusk, flat colors" };
    const content = { image, text: "Send it the same day." };

    expect(readScreenTexts(content)).toStrictEqual(["Send it the same day."]);

    const { drawing, lines } = readScreen({ after: content, before: { text: "Send it soon." } });

    expect(lines.map(({ after }) => after)).toStrictEqual([content.text, image.alt]);
    expect(drawing).toStrictEqual({ after: image.prompt, before: null });
  });

  it("tells how a picture is asked for once only that changes", () => {
    const [before, after] = ["A garden", "Another garden"].map((prompt) => ({
      image: { alt: "A finished garden", prompt },
      text: "Send it the same day.",
    }));

    expect(readScreen({ after, before }).drawing).toStrictEqual({
      after: "Another garden",
      before: "A garden",
    });

    expect(readScreen({ after, before: after }).drawing).toBeNull();
  });

  it("says when something no line tells changes, even beside a line that does", () => {
    const before = { fields: { max: 5, showsGrid: false }, question: "How many?" };
    const after = { fields: { max: 5, showsGrid: true }, question: "How many days?" };

    expect(readScreen({ after, before }).hasUnseen).toBe(true);
    expect(readScreen({ after, before: null }).hasUnseen).toBe(true);
    expect(readScreen({ after: { ...before, question: "When?" }, before }).hasUnseen).toBe(false);
  });
});
