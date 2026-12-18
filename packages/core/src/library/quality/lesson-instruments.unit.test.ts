import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { describe, expect, it } from "vitest";
import { goldenSituations } from "../simulations/situation-fixtures";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { linkSituationSteps } from "../steps/situation-steps";
import { toStepContent } from "../steps/written-screens";
import { drawLessonScreens } from "./drawn-screens";
import { placeInstruments } from "./lesson-instruments";

const DECISION = 1;
const RULE = 4;
const TWIST = 5;

const planned: [LessonSpec["screens"][number]["kind"], string | null, number | null][] = [
  ["explanation", null, null],
  ["decision", "simulation", null],
  ["explanation", null, DECISION],
  ["wayBack", "simulation", DECISION],
  ["activity", "simulation", DECISION],
  ["check", "simulation", DECISION],
];

const spec: LessonSpec = {
  canDo: "",
  description: "",
  estimatedMinutes: 3,
  screens: planned.map(([kind, activityTemplate, decision]) => ({
    activityTemplate,
    brief: "",
    decision,
    kind,
    skills: [0],
    visual: null,
    visualKind: activityTemplate ? "template" : "none",
  })),
  situation: { goal: "Compre a máquina", role: "Você", stakes: "As contas de março" },
  skills: [],
  title: "",
};

function reading(title: string): WrittenScreen {
  return {
    everydayExample: null,
    explore: null,
    image: null,
    kind: "explanation",
    text: title,
    title,
    visual: null,
  };
}

describe(placeInstruments, () => {
  it("runs the learner's rule of a written situation in that situation, on its rule slot", () => {
    const decision: WrittenScreen = {
      content: JSON.stringify(goldenSituations.parcelamento),
      kind: "activity",
      template: "simulation",
    };

    const lesson = placeInstruments({
      lesson: {
        screens: planned.map(([kind]) => reading(kind)),
        summary: { ideas: [], shape: "hub" },
      },
      spec,
      written: {
        data: [{ index: DECISION, screen: decision }],
        explores: [],
        wayBacks: [{ index: 3, instruction: "Guarde outro valor em janeiro" }],
      },
    });

    const drawn = drawLessonScreens({ lesson, tables: [] }).lesson;

    const converted = drawn.screens.map((screen) =>
      toStepContent(screen, { allowImage: false, language: "pt" }),
    );

    const steps = linkSituationSteps({ screens: converted, spec });

    expect(steps[RULE]).toMatchObject({
      content: { screen: { kind: "rule", slot: "reserveRule" } },
      kind: "simulation",
      ok: true,
    });

    expect(steps[TWIST]).toMatchObject({
      content: { screen: { kind: "twist", twist: "twelve" } },
      kind: "simulation",
    });

    const rule = steps[RULE];

    expect(rule?.ok && safeParseStepContent("simulation", rule.content).success).toBe(true);
  });
});
