import { type LessonScreen } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { describe, expect, it } from "vitest";
import { type DrawnScreen } from "../drawn-screens";
import { checkActingScreens } from "./acting-screens";
import { checkCodeNotation } from "./code-notation";

function planned(kind: LessonScreen["kind"], activityTemplate: string | null = null): LessonScreen {
  return { activityTemplate, brief: "", kind, skills: [0], visual: null, visualKind: "none" };
}

function decision(instruction: string): DrawnScreen {
  return {
    context: null,
    instruction,
    kind: "decision",
    options: [
      { consequence: { kind: "shown", quote: null, text: "A." }, isSound: true, text: "A" },
      { consequence: { kind: "shown", quote: null, text: "B." }, isSound: false, text: "B" },
    ],
    visual: null,
  };
}

function activity(content: object): DrawnScreen {
  return { content: JSON.stringify(content), kind: "activity", template: "formulaModel" };
}

function explanation(text: string): DrawnScreen {
  return {
    everydayExample: null,
    explore: null,
    image: null,
    kind: "explanation",
    text,
    title: "Idea",
    visual: null,
  };
}

function lesson(screens: DrawnScreen[]) {
  return { screens, summary: { ideas: [], shape: "hub" as const } };
}

describe(checkActingScreens, () => {
  it("keeps the instruction one short line, without the rule or the candidate code", () => {
    const spec = { screens: [planned("decision"), planned("decision"), planned("decision")] };

    const found = checkActingScreens({
      lesson: lesson([
        decision("Fix line 2 so members ship free."),
        decision(
          "Free shipping applies to members or orders of $50 or more. Choose line 2 for the checkout.",
        ),
        decision("Choose line 2: `if member or subtotal >= 50:`"),
      ]),
      spec,
    });

    expect(found.map(({ code, screen }) => ({ code, screen }))).toStrictEqual([
      { code: "instruction", screen: 1 },
      { code: "instruction", screen: 2 },
    ]);
  });

  it("refuses a picture on a decision made through a template, and a typed number as its move", () => {
    const found = checkActingScreens({
      lesson: lesson([
        activity({
          check: { kind: "numeric" },
          image: { alt: "Two posters", prompt: "Two posters" },
          prompt: "Complete the nucleus model.",
        }),
      ]),
      spec: { screens: [planned("decision", "formulaModel")] },
    });

    expect(found).toStrictEqual([
      { code: "actingScreen", problem: expect.stringContaining("picture"), screen: 0 },
      { code: "actingScreen", problem: expect.stringContaining("`choice`"), screen: 0 },
    ]);
  });

  it("leaves screens the learner doesn't act on alone", () => {
    expect(
      checkActingScreens({
        lesson: lesson([explanation("A long context. With two sentences.")]),
        spec: { screens: [planned("explanation")] },
      }),
    ).toStrictEqual([]);
  });
});

describe(checkCodeNotation, () => {
  const worked: DrawnScreen = {
    image: null,
    kind: "workedExample",
    problem: "Does a member with $28 ship free?",
    result: "Yes.",
    steps: [
      { math: String.raw`\text{True} \lor (28 \geq 50) = \text{True}`, text: "Check it." },
      { math: null, text: "So shipping is free." },
    ],
    title: "Members ship free",
    visual: null,
  };

  it("asks a code lesson to write logic with the language's operators", () => {
    const found = checkCodeNotation({
      lesson: lesson([worked]),
      spec: { screens: [planned("workedExample"), planned("activity", "codeRunner")] },
    });

    expect(found).toStrictEqual([
      { code: "codeNotation", problem: expect.stringContaining(String.raw`\lor`), screen: 0 },
    ]);
  });

  it("keeps logic symbols in a logic lesson", () => {
    expect(
      checkCodeNotation({
        lesson: lesson([worked]),
        spec: { screens: [planned("workedExample")] },
      }),
    ).toStrictEqual([]);
  });
});
