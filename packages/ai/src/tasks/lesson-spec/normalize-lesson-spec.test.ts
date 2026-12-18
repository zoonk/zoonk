import { describe, expect, it } from "vitest";
import { type RawLessonSpec, normalizeLessonSpec } from "./normalize-lesson-spec";

type RawLessonScreen = RawLessonSpec["screens"][number];

function rawScreen(overrides: Partial<RawLessonScreen>): RawLessonScreen {
  return {
    activityTemplate: null,
    brief: "Brief",
    kind: "explanation",
    skills: [1],
    visual: null,
    visualKind: "none",
    ...overrides,
  };
}

function rawSpec(screens: RawLessonScreen[]): RawLessonSpec {
  return {
    canDo: " Calculate a percent change ",
    description: " What changes in percent. ",
    screens,
    skills: [
      {
        description: " The change divided by the start. ",
        example: " 80 to 100 is 25% ",
        hard: true,
        name: " Calculate a percent change ",
        topic: " ",
        useCase: " Price rises ",
      },
    ],
    title: " Percent change ",
  };
}

const templateIds = new Set(["slider-graph", "number-line", "find-error"]);
const exploreIds = new Set(["slider-graph", "number-line"]);

describe(normalizeLessonSpec, () => {
  it("trims text, falls back to the skill name as its topic and computes minutes", () => {
    const spec = normalizeLessonSpec({
      exploreIds,
      raw: rawSpec([
        rawScreen({ kind: "hook", skills: [] }),
        rawScreen({ kind: "explanation" }),
        rawScreen({ kind: "check" }),
        rawScreen({ kind: "application" }),
      ]),
      templateIds,
    });

    expect(spec.title).toBe("Percent change");
    expect(spec.canDo).toBe("Calculate a percent change");
    expect(spec.skills[0]?.topic).toBe("Calculate a percent change");
    expect(spec.estimatedMinutes).toBe(2);
  });

  it("never plans a picture on a decision, which the learner would act on blind if it failed to draw", () => {
    const spec = normalizeLessonSpec({
      exploreIds,
      raw: rawSpec([
        rawScreen({ kind: "explanation", visual: "Two posters", visualKind: "picture" }),
        rawScreen({ kind: "decision", visual: "Two posters", visualKind: "picture" }),
        rawScreen({
          activityTemplate: "slider-graph",
          kind: "decision",
          visual: "Two posters",
          visualKind: "template",
        }),
      ]),
      templateIds,
    });

    expect(spec.screens.map(({ visual, visualKind }) => ({ visual, visualKind }))).toStrictEqual([
      { visual: "Two posters", visualKind: "picture" },
      { visual: null, visualKind: "none" },
      { visual: null, visualKind: "template" },
    ]);
  });

  it("turns skill numbers into indexes and drops unknown or repeated ones", () => {
    const spec = normalizeLessonSpec({
      exploreIds,
      raw: rawSpec([rawScreen({ skills: [1, 1, 0, 2, 1.5] })]),
      templateIds,
    });

    expect(spec.screens[0]?.skills).toStrictEqual([0]);
  });

  it("gives a one-skill lesson's screen that names no skill that skill, but never the hook", () => {
    const spec = normalizeLessonSpec({
      exploreIds,
      raw: rawSpec([
        rawScreen({ kind: "hook", skills: [] }),
        rawScreen({ kind: "check", skills: [] }),
        rawScreen({ kind: "application", skills: [7] }),
      ]),
      templateIds,
    });

    expect(spec.screens.map((screen) => screen.skills)).toStrictEqual([[], [0], [0]]);
  });

  it("writes what learners read as plain lines, without em dashes or Markdown", () => {
    const raw = rawSpec([rawScreen({ kind: "hook", skills: [] })]);
    const [skill] = raw.skills;

    const spec = normalizeLessonSpec({
      exploreIds,
      raw: {
        ...raw,
        canDo: "Calcular — e **comparar** preços",
        skills: [{ ...skill!, example: "De 80 para 100 — **25%", name: "## Calcular _juros_" }],
        title: "[Juros](https://example.com) simples",
      },
      templateIds,
    });

    expect([spec.title, spec.canDo]).toStrictEqual([
      "Juros simples",
      "Calcular, e comparar preços",
    ]);

    expect(spec.skills[0]).toMatchObject({
      example: "De 80 para 100, 25%",
      name: "Calcular juros",
      topic: "Calcular juros",
    });
  });

  it("keeps activities from the catalog and turns the others into checks", () => {
    const spec = normalizeLessonSpec({
      exploreIds,
      raw: rawSpec([
        rawScreen({ activityTemplate: " slider-graph ", kind: "activity" }),
        rawScreen({ activityTemplate: "made-up-chart", kind: "activity" }),
        rawScreen({ activityTemplate: "number-line", kind: "check" }),
      ]),
      templateIds,
    });

    expect(spec.screens.map((screen) => [screen.kind, screen.activityTemplate])).toStrictEqual([
      ["activity", "slider-graph"],
      ["check", null],
      ["check", null],
    ]);
  });

  it("makes the learner's rule after a simulation a replay of that situation, and leaves it a sentence elsewhere", () => {
    const screens = [
      rawScreen({ kind: "explanation" }),
      rawScreen({ activityTemplate: "simulation", kind: "decision" }),
      rawScreen({ activityTemplate: "slots", kind: "activity" }),
    ];

    const templates = { exploreIds, templateIds: new Set(["simulation", "slots"]) };
    const spec = normalizeLessonSpec({ ...templates, raw: rawSpec(screens) });

    const picked = normalizeLessonSpec({
      ...templates,
      raw: rawSpec([screens[0]!, rawScreen({ kind: "decision" }), screens[2]!]),
    });

    expect(spec.screens[2]).toMatchObject({ activityTemplate: "simulation", decision: 1 });
    expect(picked.screens[2]).toMatchObject({ activityTemplate: "slots", decision: null });
  });

  it("keeps a template on an explanation only when it can be explored", () => {
    const spec = normalizeLessonSpec({
      exploreIds,
      raw: rawSpec([
        rawScreen({ activityTemplate: " number-line ", kind: "explanation" }),
        rawScreen({ activityTemplate: "find-error", kind: "explanation" }),
        rawScreen({ activityTemplate: "made-up-chart", kind: "explanation" }),
      ]),
      templateIds,
    });

    expect(spec.screens.map((screen) => [screen.kind, screen.activityTemplate])).toStrictEqual([
      ["explanation", "number-line"],
      ["explanation", null],
      ["explanation", null],
    ]);
  });

  it.each([
    {
      activityTemplate: " find-error ",
      expectedTemplate: "find-error",
      expectedVisual: "A worked answer",
      expectedVisualKind: "template",
      visual: " A worked answer ",
    },
    {
      activityTemplate: "made-up-chart",
      expectedTemplate: null,
      expectedVisual: null,
      expectedVisualKind: "none",
      visual: null,
    },
  ])("normalizes application template $activityTemplate without changing its kind", (example) => {
    const spec = normalizeLessonSpec({
      exploreIds,
      raw: rawSpec([
        rawScreen({
          activityTemplate: example.activityTemplate,
          kind: "application",
          visual: example.visual,
          visualKind: "template",
        }),
      ]),
      templateIds,
    });

    expect(spec.screens.at(-1)).toMatchObject({
      activityTemplate: example.expectedTemplate,
      kind: "application",
      visual: example.expectedVisual,
      visualKind: example.expectedVisualKind,
    });
  });

  it("keeps one visual per screen, of the kind the plan names when it can be shown", () => {
    const spec = normalizeLessonSpec({
      exploreIds,
      raw: rawSpec([
        rawScreen({ visual: "A shop", visualKind: "table" }),
        rawScreen({ activityTemplate: "number-line", visual: "A shop", visualKind: "picture" }),
        rawScreen({ activityTemplate: "number-line", visual: "A shop", visualKind: "template" }),
        rawScreen({ visual: null, visualKind: "picture" }),
        rawScreen({ visual: "A shop", visualKind: "none" }),
        rawScreen({ kind: "check", visual: "A shop", visualKind: "template" }),
        rawScreen({ activityTemplate: "find-error", kind: "activity", visual: "A worked answer" }),
      ]),
      templateIds,
    });

    expect(
      spec.screens.map((screen) => [screen.visualKind, screen.visual, screen.activityTemplate]),
    ).toStrictEqual([
      ["table", null, null],
      ["picture", "A shop", null],
      ["template", null, "number-line"],
      ["none", null, null],
      ["picture", "A shop", null],
      ["picture", "A shop", null],
      ["template", "A worked answer", "find-error"],
    ]);
  });

  it("keeps a scene planned with nothing bare, and a planned visual as planned", () => {
    const moment = "Lia finds the soda can burst in the freezer. How can cold break metal?";

    const [bare, table] = [
      rawScreen({ brief: moment, kind: "hook", skills: [] }),
      rawScreen({ brief: moment, kind: "hook", skills: [], visualKind: "table" }),
    ].map(
      (hook) => normalizeLessonSpec({ exploreIds, raw: rawSpec([hook]), templateIds }).screens[0],
    );

    expect([bare?.visualKind, bare?.visual]).toStrictEqual(["none", null]);
    expect([table?.visualKind, table?.visual]).toStrictEqual(["table", null]);
  });
});
