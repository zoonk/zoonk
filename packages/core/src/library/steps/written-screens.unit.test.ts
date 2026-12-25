import {
  activityContentFixtures as fixtures,
  writtenPracticeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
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

function convertPracticePrompt(prompt: string) {
  const content = JSON.stringify({ ...numberLineActivity, prompt });
  const screen = drawnScreen({ content, kind: "activity", template: "numberLine" });
  return toStepContent(screen, { allowImage: false, language: "pt" });
}

const { busTickets, letter, plants } = writtenPracticeFixtures;

function problemsOf({ template, ...content }: { template: string }) {
  const screen = { content: JSON.stringify(content), kind: "activity", template } as const;
  const converted = toStepContent(drawnScreen(screen), { allowImage: false, language: "en" });
  return converted.ok ? [] : converted.problems;
}

/** The plants practice with one thing changed about its first case. */
function withFirstCase(change: object) {
  const [first, ...rest] = plants.fields.items;
  return { ...plants, fields: { ...plants.fields, items: [{ ...first, ...change }, ...rest] } };
}

describe(toStepContent, () => {
  it("publishes a practice whose screens each stand alone", () => {
    expect(
      Object.values(writtenPracticeFixtures).flatMap((item) => problemsOf(item)),
    ).toStrictEqual([]);
  });

  it.each([
    [
      "a wrong answer without a reply",
      withFirstCase({ misses: [{ groupId: "wait", text: "Look again." }] }),
      "wrong answer",
    ],
    ["a clue the screen doesn't show", withFirstCase({ clue: "Leaves" }), "0 times"],
    [
      "facts that change their labels",
      withFirstCase({
        clue: "Earth",
        facts: [
          { label: "Earth", value: "Damp" },
          { label: "Last watered", value: "9 days ago" },
        ],
      }),
      "change labels",
    ],
    ["two cases with one name", withFirstCase({ name: "Basil" }), "same `name`"],
    [
      "a question about somebody another screen named",
      {
        ...plants,
        opening: "You water plants for Nora this week. This mint has dry soil, so you water it.",
        prompt: "Does Nora water it?",
      },
      "names Nora",
    ],
    [
      "cases called by a letter",
      {
        ...plants,
        fields: {
          ...plants.fields,
          items: plants.fields.items.map((item, index) => ({
            ...item,
            text: `Look at plant ${"ABCD".charAt(index)} now.`,
          })),
        },
      },
      "plant A",
    ],
    [
      "a screen too long to read at a glance",
      withFirstCase({ text: "The fern stands there and waits for you. ".repeat(6) }),
      "or fewer",
    ],
    [
      "a story that already gives the words to find",
      { ...letter, opening: "A father writes: your blue coat hangs by the door." },
      "opening already says",
    ],
    [
      "a piece that's right and wrong at once",
      {
        ...busTickets,
        fields: {
          ...busTickets.fields,
          steps: busTickets.fields.steps.map((step) => ({
            ...step,
            others: [{ line: "No.", text: step.answer[0] }],
          })),
        },
      },
      "same as a right one",
    ],
  ])("holds back %s", (_, practice, said) => {
    expect(problemsOf(practice).join("\n")).toContain(said);
  });

  it("refuses a newly written activity without its opening", () => {
    const content = JSON.stringify({ ...numberLineActivity, opening: undefined });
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

  it("keeps the correct choice out of the opening", () => {
    const content = JSON.stringify({
      ...fixtures.notationPlayer,
      opening: "Nora hums a tune. It moves BY STEPS.",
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
