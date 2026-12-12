import { describe, expect, it } from "vitest";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { CGU } from "./_test-utils/cgu-written";
import { planOptionMock } from "./mock-option-plan";
import { listMockOptions } from "./mock-options";
import { type MockCandidate, outlineMock } from "./mock-plan";
import { outlineWrittenPrompts, planWrittenTest } from "./written-test-plan";

function candidate(index: number): MockCandidate {
  return {
    answered: false,
    area: "Control",
    difficulty: null,
    itemFormat: "multipleChoice",
    itemId: `objective-${index}`,
    skillId: "control",
  };
}

describe("written mock options", () => {
  it("keeps the existing objective counts and clocks and names both CGU sittings before prompts exist", () => {
    const options = listMockOptions({ goalAreas: ["Control", "Writing"], structure: CGU });
    const [objective, written, full] = options;

    const objectiveSection = {
      kind: "objective",
      minutes: 300,
      name: "Objective test",
      questions: 170,
      session: "Morning",
    };

    const writtenSection = {
      kind: "written",
      minutes: 210,
      name: "Written test",
      questions: 2,
      session: "Afternoon",
    };

    expect(options).toHaveLength(3);

    expect(objective).toMatchObject({
      kind: "objective",
      minutes: 300,
      objectiveOnly: true,
      questions: 170,
      sections: [objectiveSection],
    });

    expect(written).toMatchObject({
      kind: "written",
      minutes: 210,
      pacing: "official",
      questions: 0,
      sections: [writtenSection],
    });

    expect(full).toMatchObject({
      kind: "full",
      minutes: 510,
      questions: 170,
      sections: [objectiveSection, writtenSection],
    });

    const candidates = Array.from({ length: 170 }, (_, index) => candidate(index));

    const essays = [
      { itemId: "prompt-short", taskKey: "short" },
      { itemId: "prompt-long", taskKey: "long" },
    ];

    for (const option of options) {
      const plan = planOptionMock({ candidates, essays, option, structure: CGU });
      const previous = outlineMock({ fullLength: true, structure: CGU });
      const expectedObjective = option.kind === "written" ? [] : previous.sections;
      const actualObjective = plan.sections.filter((section) => section.questions > 0);

      expect(actualObjective.map(({ minutes, questions }) => [questions, minutes])).toStrictEqual(
        expectedObjective.map(({ minutes, questions }) => [questions, minutes]),
      );

      expect(plan.minutes).toBe(option.minutes);
    }
  });

  it("uses the mixed paper's writing pace when sitting its six problems alone", () => {
    const structure: ExamStructure = {
      ...CGU,
      mock: CGU.mock && {
        ...CGU.mock,
        sections: [
          {
            day: null,
            kind: "objective",
            minutes: 235,
            name: "Physics",
            questions: 20,
            tools: "Calculator",
          },
          {
            day: null,
            kind: "written",
            minutes: 235,
            name: "Physics",
            ownName: "Extended responses",
            questions: null,
            tasks: [{ count: 6, description: "Problems" }],
          },
        ],
        totalQuestions: 20,
      },
    };

    const options = listMockOptions({ goalAreas: ["Control"], structure });
    const essays = outlineWrittenPrompts({ day: null, structure });
    const candidates = Array.from({ length: 20 }, (_, index) => candidate(index));

    expect(options).toMatchObject([
      { kind: "full", minutes: 235 },
      { kind: "written", minutes: 118, pacing: "practice" },
    ]);

    for (const option of options) {
      const plan = planOptionMock({ candidates, essays, option, structure });

      expect(plan.sections).toMatchObject([
        {
          essays: essays.map(({ itemId }) => itemId),
          minutes: option.minutes,
          questions: option.questions,
          tools: "Calculator",
        },
      ]);
    }
  });

  it("drops an implausible saved count across the sitting's written parts", () => {
    const section = CGU.mock?.sections.find(({ kind }) => kind === "written");

    const structure: ExamStructure = {
      ...CGU,
      mock:
        (CGU.mock &&
          section && {
            ...CGU.mock,
            sections: ["First", "Second"].map((name) => ({
              ...section,
              name,
              tasks: [{ count: 13, description: name, key: name }],
            })),
          }) ||
        null,
    };

    const prompts = outlineWrittenPrompts({ day: null, structure });

    expect(prompts).toHaveLength(2);
    expect(prompts.map(({ taskKey }) => taskKey)).not.toContain("First");
  });

  it("requires one distinct prompt per slot on the chosen exam day", () => {
    const sections = CGU.mock?.sections ?? [];
    const cguWritten = sections[1]!;

    const structure: ExamStructure = {
      ...CGU,
      mock: CGU.mock && {
        ...CGU.mock,
        sections: [
          {
            ...cguWritten,
            day: 1,
            tasks: [{ count: 2, description: "Two questions", key: "short" }],
          },
          {
            ...cguWritten,
            day: 2,
            tasks: [{ count: 1, description: "Optional paper", key: "optional" }],
          },
        ],
      },
    };

    const essays = [
      { itemId: "one", taskKey: "short" },
      { itemId: "one", taskKey: "short" },
      { itemId: "other-day", taskKey: "optional" },
    ];

    expect(planWrittenTest({ day: 1, essays, structure })).toMatchObject({
      sections: [],
      written: [{ asked: false }],
    });

    expect(
      planWrittenTest({
        day: 1,
        essays: [...essays, { itemId: "two", taskKey: "short" }],
        structure,
      }),
    ).toMatchObject({
      minutes: 210,
      sections: [{ essays: ["one", "two"] }],
      written: [{ asked: true }],
    });

    expect(planWrittenTest({ day: 2, essays, structure })).toMatchObject({
      sections: [{ essays: ["other-day"] }],
      written: [{ asked: true }],
    });
  });
});
