import { describe, expect, it } from "vitest";
import { changesLine, readScreen, readScreenTexts } from "./screen-lines";

function toTry(works: object, miss: object) {
  return {
    drawn: {
      ask: "Drop it.",
      drawing: "00000000-0000-4000-8000-000000000001",
      kind: "try",
      misses: [miss],
      press: "Let go",
      start: 0,
      works,
    },
    text: "",
    title: "Your turn",
  };
}

function answersOf(after: unknown, before: unknown) {
  return readScreen({ after, before })
    .lines.filter((line) => line.role === "answer")
    .map((line) => [line.after, line.correct?.before, line.correct?.after]);
}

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

  it("tells an approver each case to sort, where it goes and why, once", () => {
    const { hasUnseen, lines } = readScreen({
      after: {
        check: { explanation: "The third is a habit.", kind: "interaction" },
        fields: {
          groups: [
            { id: "p1", label: "Wait", rule: "Wait" },
            { id: "p2", label: "Call", rule: "Call" },
          ],
          items: [
            { groupId: "p2", id: "p3", text: "Late three times", why: "A note didn't work." },
          ],
        },
        prompt: "What does it need?",
        template: "categorize",
      },
      before: null,
    });

    expect(lines.map(({ after }) => after)).toStrictEqual([
      "What does it need?",
      "The third is a habit.",
      "Wait",
      "Call",
      "Late three times → Call",
      "A note didn't work.",
    ]);

    expect(hasUnseen).toBe(false);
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

  it("says a drawn screen's words once, and nothing of where they're drawn", () => {
    const [before, after] = ["It falls left.", "It lands left."].map((says, index) => ({
      drawn: {
        after: says,
        afterMarks: [],
        drawing: `00000000-0000-4000-8000-00000000000${index}`,
        kind: "watch",
        marks: [],
        place: index,
        press: "Let go",
        start: index,
        text: "Watch the ball.",
        word: "left",
      },
      text: `Watch the ball.\n\n${says}`,
      title: "Where it falls",
    }));

    const { hasUnseen, lines } = readScreen({ after, before });

    expect(hasUnseen).toBe(false);

    expect(lines.map((line) => [line.before, line.after])).toStrictEqual([
      ["Where it falls", "Where it falls"],
      ["Watch the ball.", "Watch the ball."],
      ["Let go", "Let go"],
      ["left", "left"],
      ["It falls left.", "It lands left."],
    ]);

    // Its button, and words beside the drawing that aren't the ones on it.
    const sly = { ...after, drawn: { ...after?.drawn, press: "Agree" }, text: "Anything else." };
    const shown = readScreen({ after: sly, before: after }).lines;

    expect(
      shown.filter((line) => changesLine(line)).map((line) => [line.before, line.after]),
    ).toStrictEqual([
      [null, "Anything else."],
      ["Let go", "Agree"],
    ]);
  });

  it("marks the right ending of a try, and says when another one is", () => {
    const [left = {}, right = {}] = ["left", "right"].map((word, index) => ({
      line: `It fell on the ${word}.`,
      places: [index],
      word,
    }));

    const now = toTry(right, left);

    expect(answersOf(now, now)).toStrictEqual([
      ["right", true, true],
      ["left", false, false],
    ]);

    expect(readScreen({ after: toTry(left, right), before: now }).lines).toContainEqual({
      after: "left",
      before: "right",
      correct: { after: true, before: true },
      role: "answer",
    });
  });

  it("says when something no line tells changes, even beside a line that does", () => {
    const before = { fields: { max: 5, showsGrid: false }, question: "How many?" };
    const after = { fields: { max: 5, showsGrid: true }, question: "How many days?" };

    expect(readScreen({ after, before }).hasUnseen).toBe(true);
    expect(readScreen({ after, before: null }).hasUnseen).toBe(true);
    expect(readScreen({ after: { ...before, question: "When?" }, before }).hasUnseen).toBe(false);
  });
});
