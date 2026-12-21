import { activityContentFixtures as fixtures } from "@zoonk/testing/fixtures/activity-contents";
import { numericCheck } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { describe, expect, it } from "vitest";
import { numberLineActivity } from "../quality/_test-utils/number-line-activity";
import {
  drawnScreen,
  writtenTemperatureLesson,
  writtenTypedAnswer,
} from "../quality/_test-utils/written-lessons";
import { toStepContent } from "./written-screens";

const screens = writtenTemperatureLesson().screens;

function screenAt(index: number) {
  const screen = screens[index];

  if (!screen) {
    throw new Error(`No screen ${index}`);
  }

  return screen;
}

function convertSort(labels: string[], language: string) {
  const fields = {
    ...fixtures.categorize.fields,
    items: labels.map((text, index) => ({
      groupId: fixtures.categorize.fields.groups[index % 2]?.id,
      id: `card${index}`,
      text,
      why: "Follow the table.",
    })),
  };

  const content = JSON.stringify({
    ...fixtures.categorize,
    fields,
    practice: numberLineActivity.practice,
    prompt: "Sort the cards.",
  });

  return toStepContent(drawnScreen({ content, kind: "activity", template: "categorize" }), {
    allowImage: false,
    language,
  });
}

function convertPracticePrompt(prompt: string) {
  const content = JSON.stringify({ ...numberLineActivity, prompt });
  const screen = drawnScreen({ content, kind: "activity", template: "numberLine" });
  return toStepContent(screen, { allowImage: false, language: "pt" });
}

describe(toStepContent, () => {
  it("refuses a newly written activity without its bridge and hints", () => {
    const content = JSON.stringify({ ...numberLineActivity, practice: undefined });
    const activity = { content, kind: "activity", template: "numberLine" } as const;

    expect(
      toStepContent(drawnScreen(activity), { allowImage: false, language: "en" }),
    ).toMatchObject({ ok: false });
  });

  it("keeps a long setup and a second instruction out of the tool title", () => {
    expect(convertPracticePrompt("Distribua os R$ 2.400.").ok).toBe(true);
    expect(convertPracticePrompt("Arraste o ponto. Veja onde para.").ok).toBe(false);

    expect(
      convertPracticePrompt(
        "Arraste o ponto da manhã até a temperatura que o termômetro marca ao meio-dia.",
      ).ok,
    ).toBe(false);
  });

  it("allows a stated output target but keeps the control setting out of the bridge and hints", () => {
    const check = {
      answer: 0.5,
      explanation: "A corrente cai quando a resistência sobe.",
      inputs: [{ name: "R", value: 12 }],
      kind: "numeric",
      question: "Ajuste a corrente.",
      tolerance: { kind: "absolute", value: 0 },
    };

    const fields = {
      outputs: [{ formula: "6/R", id: "i", label: "Corrente" }],
      variables: [{ initial: 30, label: "Resistência", max: 30, min: 10, name: "R", step: 2 }],
    };

    function convert(text: string) {
      const practice = {
        ...numberLineActivity.practice,
        hints: [{ text: "Mova o controle." }, { text }],
      };

      const content = JSON.stringify({
        ...fixtures.formulaModel,
        check,
        fields,
        practice,
        prompt: "Chegue a 0,5 A.",
      });

      return toStepContent(drawnScreen({ content, kind: "activity", template: "formulaModel" }), {
        allowImage: false,
        language: "pt",
      });
    }

    expect(convert("Compare com a meta de 0,5 A.").ok).toBe(true);
    expect(convert("Pare em 12,0 Ω.").ok).toBe(false);
  });

  it("lets a hint name a scale without revealing the measured answer", () => {
    const fields = {
      outputs: [{ formula: "length", id: "reading", label: "Your measurement" }],
      shapes: {
        alt: "A movable guide on a scale",
        items: [{ kind: "line", x: "guide", x2: "guide+20", y: "30", y2: "30" }],
      },
      variables: [
        { initial: 0, label: "Guide", max: 4, min: 0, name: "guide", step: 1 },
        { initial: 1, label: "Length", max: 10, min: 1, name: "length", step: 1 },
      ],
    };

    function convert(text: string) {
      const content = JSON.stringify({
        check: numericCheck(6, {
          inputs: [
            { name: "guide", value: 2 },
            { name: "length", value: 6 },
          ],
          unit: "cm",
        }),
        fields,
        practice: {
          ...numberLineActivity.practice,
          hints: [{ text: "Slide the guide." }, { text }],
        },
        prompt: "Measure the length.",
      });

      return toStepContent(drawnScreen({ content, kind: "activity", template: "formulaModel" }), {
        allowImage: false,
        language: "en",
      });
    }

    expect(convert("Each division is 2 cm.").ok).toBe(true);
    expect(convert("Set the length to 6 cm.").ok).toBe(false);
  });

  it("sends a two-way sort back for repair when a single card token sorts it", () => {
    expect(convertSort(["5,1 g A", "5,2 g B", "5,3 g C", "5,4 g D"], "pt").ok).toBe(true);
    expect(convertSort(["5,1 g A", "5,2 g B", "5,1 g C", "5,4 g D"], "pt").ok).toBe(false);
    expect(convertSort(["não sai", "chega", "não entra", "volta"], "pt").ok).toBe(false);
    expect(convertSort(["5 kg", "2 L", "3 kg", "1 L"], "en").ok).toBe(false);
    expect(convertSort(["not cold", "warm", "not wet", "dry"], "en").ok).toBe(false);
    expect(convertSort(["Store A", "Moved B", "Stores C", "Sold D"], "en").ok).toBe(false);
  });

  it("rejects practice cues and choices that give away the target", () => {
    const practice = numberLineActivity.practice;
    const groups = fixtures.categorize.fields;
    const solver = fixtures.stepSolver.fields;

    const cases = [
      {
        ...fixtures.markText,
        practice: {
          ...fixtures.markText.practice,
          hints: [{ text: "Tap one word per line." }, { text: "Start with “here”." }],
        },
      },
      ...["A NEW substance forms.", "Burning wood: something new forms!"].map((text) => ({
        ...fixtures.categorize,
        fields: {
          ...groups,
          items: groups.items.map((item) => ({
            ...item,
            text: item.groupId === "chemical" ? text : item.text,
          })),
        },
        practice,
        prompt: "Group the changes.",
      })),
      {
        ...fixtures.stepSolver,
        check: { ...numberLineActivity.check, answer: solver.steps.at(-1)?.value },
        practice,
        prompt: "Choose each operation.",
      },
      {
        ...fixtures.stepSolver,
        fields: {
          ...solver,
          steps: solver.steps.map((step) => ({
            ...step,
            choices: step.choices.map((choice) => ({
              ...choice,
              text: choice.isCorrect ? `${step.expression} = ${step.value}` : choice.text,
            })),
          })),
        },
        practice,
        prompt: "Choose each operation.",
      },
    ];

    for (const content of cases) {
      const activity = drawnScreen({
        content: JSON.stringify(content),
        kind: "activity",
        template: content.template,
      });

      expect(toStepContent(activity, { allowImage: false, language: "en" })).toMatchObject({
        ok: false,
        problems: [expect.stringContaining("practice:")],
      });
    }
  });

  it("keeps the correct choice out of the invitation", () => {
    const practice = {
      ...numberLineActivity.practice,
      bridge: { text: "It moves BY STEPS. Listen for the change.", title: "Listen to the tune" },
    };

    const content = JSON.stringify({
      ...fixtures.notationPlayer,
      practice,
      prompt: "Play the notes.",
    });

    const activity = drawnScreen({ content, kind: "activity", template: "notationPlayer" });

    expect(toStepContent(activity, { allowImage: false, language: "en" }).ok).toBe(false);
  });

  it("turns a calculation into a check whose options code computed, in increasing order", () => {
    const converted = toStepContent(drawnScreen(screenAt(3)), {
      allowImage: false,
      language: "en",
    });

    expect(converted).toMatchObject({
      content: {
        options: [
          {
            id: "a",
            isCorrect: false,
            reason: "A rise moves up the thermometer, not down.",
            text: "-11\u00A0°C",
          },
          {
            id: "b",
            isCorrect: true,
            reason: "You start at -4 °C and move 7 degrees up.",
            text: "3\u00A0°C",
          },
          { id: "c", isCorrect: false, text: "11\u00A0°C" },
        ],
        question:
          "At 6 am it was -4 °C. By noon it warmed up 7 degrees. What's the temperature now?",
      },
      kind: "check",
      mathItem: { question: expect.stringContaining("{start}") },
      ok: true,
    });
  });

  it("keeps each option's picture on a question whose options are pictures, never on a version", () => {
    const doorways = {
      basis: null,
      context: null,
      image: null,
      kind: "check" as const,
      options: [
        {
          isCorrect: true,
          picture: {
            alt: " A tall doorway with a pointed arch ",
            prompt: "A stone church doorway with a pointed arch, alone",
          },
          reason: "The pointed arch is Gothic.",
          text: "Gothic",
        },
        {
          isCorrect: false,
          picture: {
            alt: "A low doorway with a round arch",
            prompt: "A stone church doorway with a round arch, alone",
          },
          reason: "A round arch is Romanesque.",
          text: "Romanesque",
        },
      ],
      question: "Which doorway is Gothic?",
      standsAlone: false,
      visual: null,
    };

    const shared = toStepContent(drawnScreen(doorways), { allowImage: true, language: "en" });
    const version = toStepContent(drawnScreen(doorways), { allowImage: false, language: "en" });

    const pictures = (converted: typeof shared) =>
      converted.ok && "options" in converted.content
        ? (converted.content.options as { picture?: { alt: string } }[]).map(
            (option) => option.picture?.alt ?? null,
          )
        : null;

    expect(pictures(shared)?.toSorted()).toStrictEqual([
      "A low doorway with a round arch",
      "A tall doorway with a pointed arch",
    ]);

    expect(pictures(version)).toStrictEqual([null, null]);
  });

  it("keeps a valid template to explore on an explanation and leaves out one that isn't", () => {
    const explanation = screenAt(1);

    if (explanation.kind !== "explanation") {
      throw new Error("Screen 2 is an explanation");
    }

    const fields = {
      label: "Temperature",
      max: 7,
      min: -5,
      moves: [{ by: 3 }, { by: 5 }],
      start: -3,
      step: 1,
      unit: "°C",
    };

    const withExplore = (content: object) => ({
      ...explanation,
      explore: { content: JSON.stringify(content), template: "numberLine" },
    });

    const valid = toStepContent(drawnScreen(withExplore({ check: { kind: "numeric" }, fields })), {
      allowImage: false,
      language: "en",
    });

    const invalid = toStepContent(drawnScreen(withExplore({ fields: { ...fields, moves: [] } })), {
      allowImage: false,
      language: "en",
    });

    expect(valid).toMatchObject({
      content: { explore: { fields, template: "numberLine" } },
      kind: "explanation",
      ok: true,
    });

    expect(invalid.ok && "explore" in invalid.content).toBe(false);
    expect(invalid.ok).toBe(true);
  });

  it("keeps every accepted answer, however long, and leaves out an empty one", () => {
    const long = `It goes up ${"one degree at a time ".repeat(10)}`.trim();

    const converted = toStepContent(
      drawnScreen({ ...writtenTypedAnswer(), acceptedAnswers: ["3 °C", " ", long] }),
      { allowImage: false, language: "en" },
    );

    expect(converted).toMatchObject({ content: { acceptedAnswers: ["3 °C", long] }, ok: true });
  });
});
