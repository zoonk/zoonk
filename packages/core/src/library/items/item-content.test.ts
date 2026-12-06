import { describe, expect, it } from "vitest";
import { readWritingPrompt } from "../../exams/essays/writing-contract";
import { generatedMultipleChoice } from "./_test-utils/generated-items";
import { discountMath } from "./_test-utils/math-problems";
import { parseItemContent, toStoredItem } from "./item-content";

function storedOption(text: string, isCorrect = false) {
  return { isCorrect, misconception: isCorrect ? null : "A trap", reason: "Because.", text };
}

describe(toStoredItem, () => {
  const answers = ["True", "False", "Not given"].map((text, index) =>
    storedOption(text, index === 2),
  );

  it("shuffles options once, unless their order is part of the question", () => {
    const shuffled = toStoredItem(generatedMultipleChoice({ options: answers }));
    const fixed = toStoredItem(generatedMultipleChoice({ fixedOrder: true, options: answers }));

    expect(shuffled.content).toMatchObject({ fixedOrder: false, select: 1 });
    expect(fixed.content).toMatchObject({ fixedOrder: true, options: answers });
  });

  it("stores how many options the learner picks and how a number is entered", () => {
    const picked = toStoredItem(generatedMultipleChoice({ options: answers }), { select: "all" });

    const numeric = toStoredItem(
      {
        context: null,
        difficulty: "medium",
        format: "numeric",
        math: discountMath,
        otherSolutions: [],
        question: "A shirt costs {price} and is {discount}% off. How much do you pay?",
      },
      { entry: { kind: "decimals", places: 2 } },
    );

    expect(picked.content).toMatchObject({ select: "all" });
    expect(numeric.content).toMatchObject({ entry: { kind: "decimals", places: 2 } });
  });
});

describe(parseItemContent, () => {
  it("retains a written task's scoring basis while keeping the practice key out of its question view", () => {
    const criterion = { id: "authority", name: "Explain the authority", points: 9.5 };

    const writing = {
      aspects: [
        { criterionId: criterion.id, description: "Identify the external auditor.", points: 9.5 },
      ],
      assessedSkillIds: ["00000000-0000-4000-8000-000000000001"],
      charactersPerLine: 45,
      criteria: [criterion],
      grading: {
        criteria: [
          {
            citation: { passage: "Authority: 9.50 points", sourceId: "notice" },
            id: criterion.id,
            points: 9.5,
            text: criterion.name,
          },
        ],
        language: null,
        rounding: null,
        zeroing: [],
      },
      keySource: "practiceKey",
      lines: 30,
      minimumWords: 0,
      points: 9.5,
      taskKey: "p4-short",
      title: "External audit",
      unit: "answer",
    };

    const item = parseItemContent({
      content: {
        context: null,
        keyPoints: ["Identify the auditor."],
        question: "Who audits the accounts?",
        rubric: [
          { criterion: criterion.name, description: "Identify the authority.", points: null },
        ],
        sampleOutline: "Name the authority and give its role.",
        writing,
      },
      format: "essay",
    });

    const { charactersPerLine: _savedWidth, ...basis } = writing;

    expect(item).toMatchObject({ content: { writing: basis } });
    expect(item).not.toHaveProperty("content.writing.charactersPerLine");

    const question = readWritingPrompt(writing);

    expect(question).toMatchObject({ charactersPerLine: 87, maxCharactersPerLine: 160 });
    expect(question.criteria).toStrictEqual([criterion]);
    expect(question).not.toHaveProperty("aspects");
    expect(question).not.toHaveProperty("grading");
    expect(question).not.toHaveProperty("assessedSkillIds");
  });
});
