import { describe, expect, it } from "vitest";
import { findLessonTextProblems, findPlainTextProblems, repairPlainText } from "./learner-text";
import { checkScenarioText } from "./scenario-text";

describe(findPlainTextProblems, () => {
  it("reads nested choices as plain text, even when a lesson player could hide the marks", () => {
    const choices = [
      "**gro&szlig;en**",
      "M&#xFC;nchen",
      "_Köln_",
      "`Hallo`",
      "x^{2}",
      "[hi](url)",
      "<b>ja</b>",
      String.raw`\frac{1}{2}`,
      "~~bad~~",
    ];

    const problems = findPlainTextProblems({ choices }).join(" ");

    for (const text of choices) {
      expect(problems).toContain(text);
    }
  });

  it("keeps literal language, prices, comparisons and gaps", () => {
    const texts = [
      "«où» — ¿cómo?",
      "A & B; B&Bs;",
      "2 * 3 < 7",
      "2*3*4 = 24",
      "Where __ you?",
      "> 5",
      "$5 or $10",
      "R$ 25",
      "user_id",
      "Hier ___ ich.",
      "你[BLANK]吗？",
      "İş",
      "مَرْحَبًا",
    ];

    expect(texts.map((text) => repairPlainText(text))).toStrictEqual(texts);
    expect(findPlainTextProblems(texts)).toStrictEqual([]);
  });

  it("never turns an invalid escape into an unpaired surrogate or invisible control", () => {
    for (const text of ["&#xD800;", "&#0;", "&#1;", "&#x110000;"]) {
      expect(repairPlainText(text)).toBe(text);
      expect(findPlainTextProblems(text)).not.toHaveLength(0);
    }
  });

  it("keeps supported markup in lesson explanations and checks the same text on a tile", () => {
    const explanation = "Compare `<b>` and `&lt;b&gt;` at $x^{2}$";

    expect(findLessonTextProblems({ explanation })).toStrictEqual([]);
    expect(findLessonTextProblems({ words: [{ distractors: [explanation] }] })).not.toHaveLength(0);
  });

  it("checks a scenario’s visible objectives without changing the private character brief", () => {
    const characterBrief = "Remember **the booking** for M&uuml;nchen.";

    const result = checkScenarioText({
      character: { name: "Tom", place: "Hotel", role: "Guest" },
      characterBrief,
      hintPairs: [{ meaning: "The **station**", phrase: "M&uuml;nchen" }],
      hints: ["M&uuml;nchen"],
      objectives: [{ description: "Ask for a room.", label: "<b>Book</b>", lines: ["Hi"] }],
      openingLine: "Hi",
      situation: "Book a room",
      title: "M&uuml;nchen",
    });

    expect(result.scenario).toMatchObject({
      characterBrief,
      hintPairs: [{ meaning: "The station", phrase: "München" }],
      hints: ["München"],
      title: "München",
    });

    expect(result.remaining).toStrictEqual([expect.stringContaining("<b>Book</b>")]);
  });
});
