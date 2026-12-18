import {
  challengePlotFixture,
  writtenChallengeCaseFixture,
} from "@zoonk/testing/fixtures/challenge-written-case";
import { brazilRegionsMapFixture } from "@zoonk/testing/fixtures/map-visuals";
import { describe, expect, it } from "vitest";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { checkWrittenChallenge } from "./challenge-case-content";

type WrittenCase = ReturnType<typeof writtenChallengeCaseFixture>;

function withStrongestFirst(written: WrittenCase): WrittenCase {
  return {
    ...written,
    nodes: written.nodes.map((node) => ({
      ...node,
      choices: node.choices.toSorted((first, second) =>
        first.quality === "strong" ? -1 : Number(second.quality === "strong"),
      ),
    })),
  };
}

function choiceIdsByNode(written: WrittenCase): string[][] {
  const { content } = checkWrittenChallenge({
    language: "en",
    tables: [],
    variant: "work",
    written,
  });

  return content?.nodes.map((node) => node.choices.map((choice) => choice.id)) ?? [];
}

describe(checkWrittenChallenge, () => {
  it("refuses a what-if whose reveal depends on the guess, has replies or runs past two predictions", () => {
    const { content, problems } = checkWrittenChallenge({
      language: "en",
      tables: [],
      variant: "whatIf",
      written: writtenChallengeCaseFixture(),
    });

    expect(content).toBeNull();

    expect(problems).toStrictEqual(
      expect.arrayContaining([
        expect.stringContaining('Prediction "start": give every choice the same time jump'),
        expect.stringContaining('Prediction "start": the revealed panel is the answer'),
        'A "What if" asks exactly 2 predictions on every path',
      ]),
    );
  });

  it("refuses a prediction whose answer is already on the panel above it", () => {
    const written = writtenChallengeCaseFixture();

    const { problems } = checkWrittenChallenge({
      language: "en",
      tables: [],
      variant: "whatIf",
      written: {
        ...written,
        nodes: written.nodes.map((node) => ({
          ...node,
          choices: node.choices.map((choice) =>
            node.id === written.startNodeId && choice.quality === "strong"
              ? { ...choice, text: "3.4%" }
              : choice,
          ),
        })),
      },
    });

    expect(problems).toContainEqual(
      expect.stringContaining('Prediction "start": its answer "3.4%" is on screen before the pick'),
    );

    expect(
      checkWrittenChallenge({ language: "en", tables: [], variant: "whatIf", written }).problems,
    ).not.toContainEqual(expect.stringContaining("is on screen before the pick"));

    const twelve = checkWrittenChallenge({
      language: "en",
      tables: [],
      variant: "whatIf",
      written: {
        ...written,
        nodes: written.nodes.map((node) =>
          node.id === written.startNodeId
            ? {
                ...node,
                choices: node.choices.map((choice) =>
                  choice.quality === "strong" ? { ...choice, text: "2" } : choice,
                ),
                messages: node.messages.map((message) => ({
                  ...message,
                  text: "12 came, 1.2 kg each.",
                })),
              }
            : node,
        ),
      },
    });

    expect(twelve.problems).not.toContainEqual(
      expect.stringContaining("is on screen before the pick"),
    );
  });

  it("refuses a source credit on a challenge without a visual", () => {
    const written = { ...writtenChallengeCaseFixture(), summary: ["Quelle: IBGE"] };

    expect(
      checkWrittenChallenge({ language: "de", tables: [], variant: "work", written }).problems,
    ).toStrictEqual([expect.stringContaining("Quelle: IBGE")]);
  });

  it("round-trips a decision's plot and leaves other decisions without a visual", () => {
    const written = writtenChallengeCaseFixture();

    const visual = challengePlotFixture();

    const { content } = checkWrittenChallenge({
      language: "en",
      tables: [],
      variant: "work",
      written: {
        ...written,
        nodes: written.nodes.map((node) =>
          node.id === written.startNodeId ? { ...node, visual } : node,
        ),
      },
    });

    const payload = JSON.stringify(content);
    const restored = safeParseStepContent("challenge", JSON.parse(payload));

    expect(restored.success && restored.data.nodes.map((node) => node.visual)).toStrictEqual(
      written.nodes.map((node) => (node.id === written.startNodeId ? visual : undefined)),
    );
  });

  it("requires the chart each decision points to and rejects references in endings", () => {
    const written = writtenChallengeCaseFixture();

    const nodes = written.nodes.map((node) => ({
      ...node,
      prompt: node.id === written.startNodeId ? "Was steht im Diagramm?" : node.prompt,
    }));

    const missing = checkWrittenChallenge({
      language: "de",
      tables: [],
      variant: "work",
      written: { ...written, nodes },
    });

    expect(missing.problems).toStrictEqual([
      expect.stringContaining("points at a chart or map but shows none"),
    ]);

    const withChart = {
      ...written,
      nodes: nodes.map((node) =>
        node.id === written.startNodeId ? { ...node, visual: challengePlotFixture() } : node,
      ),
    };

    expect(
      checkWrittenChallenge({ language: "de", tables: [], variant: "work", written: withChart })
        .problems,
    ).toStrictEqual([]);

    const endings = withChart.endings.map((ending, index) =>
      index === 0 ? { ...ending, outcome: "Das Diagramm zeigt den Druck." } : ending,
    );

    expect(
      checkWrittenChallenge({
        language: "de",
        tables: [],
        variant: "work",
        written: { ...withChart, endings },
      }).problems,
    ).toStrictEqual([expect.stringContaining("the ending shows neither")]);
  });

  it.each([
    ["es", "¿Qué valor señala el punto A en esta gráfica?", true],
    ["en", "Record the medication in the chart.", false],
  ])("checks whether a %s decision prompt needs a chart (%s)", (language, prompt, needsChart) => {
    const written = writtenChallengeCaseFixture();

    const nodes = written.nodes.map((node) =>
      node.id === written.startNodeId ? { ...node, prompt } : node,
    );

    const { problems } = checkWrittenChallenge({
      language,
      tables: [],
      variant: "work",
      written: { ...written, nodes },
    });

    const missingChart = expect.stringContaining('Decision "start" points at a chart');

    expect(problems).toStrictEqual(needsChart ? [missingChart] : []);
  });

  it("repairs a decision's map and names what only the writer can fix", () => {
    const written = writtenChallengeCaseFixture();
    const map = brazilRegionsMapFixture();
    const [low, high] = map.classes;

    const withMap = (visual: typeof map) => ({
      ...written,
      nodes: written.nodes.map((node) =>
        node.id === written.startNodeId
          ? { ...node, prompt: "Qual região fica mais escura no mapa?", visual }
          : node,
      ),
    });

    const misplaced = {
      ...map,
      classes: [
        { ...low!, regions: [...low!.regions, { id: "n", name: "Norte", value: 6.4 }] },
        { ...high!, regions: high!.regions.filter((region) => region.id !== "BR-N") },
      ],
    };

    const checked = checkWrittenChallenge({
      language: "pt",
      tables: [],
      variant: "work",
      written: withMap(misplaced),
    });

    expect(checked.problems).toStrictEqual([]);

    expect(
      checked.content?.nodes.find((node) => node.id === written.startNodeId)?.visual,
    ).toStrictEqual(map);

    const unknown = {
      ...map,
      classes: [
        { ...low!, regions: [...low!.regions, { id: "BR-SP", name: "São Paulo", value: 3 }] },
        high!,
      ],
    };

    expect(
      checkWrittenChallenge({
        language: "pt",
        tables: [],
        variant: "work",
        written: withMap(unknown),
      }).problems,
    ).toStrictEqual([
      expect.stringContaining(
        'Decision "start": The map\'s region "BR-SP" (São Paulo) isn\'t on the `brazil-regions` map',
      ),
      expect.stringContaining("BR-N = North"),
    ]);

    const nodes = written.nodes.map((node) =>
      node.id === written.startNodeId
        ? { ...node, prompt: "Qual região fica mais escura no mapa?" }
        : node,
    );

    expect(
      checkWrittenChallenge({
        language: "pt",
        tables: [],
        variant: "work",
        written: { ...written, nodes },
      }).problems,
    ).toStrictEqual([expect.stringContaining("points at a chart or map but shows none")]);
  });

  it.each(["Pressure: ███", "y | * * *"])(
    "rejects a one-line drawing in learner text (%s)",
    (drawing) => {
      const written = { ...writtenChallengeCaseFixture(), summary: [drawing] };

      const checked = checkWrittenChallenge({
        language: "en",
        tables: [],
        variant: "work",
        written,
      });

      expect(checked.content).toBeNull();
      expect(checked.problems).toStrictEqual([expect.stringContaining("with characters")]);
    },
  );

  it("doesn't keep the strongest choice first in every decision", () => {
    const written = withStrongestFirst(writtenChallengeCaseFixture());

    const { content } = checkWrittenChallenge({
      language: "en",
      tables: [],
      variant: "work",
      written,
    });

    expect(written.nodes.every((node) => node.choices[0]?.quality === "strong")).toBe(true);

    const firstQualities = content?.nodes.map((node) => node.choices[0]?.quality) ?? [];

    expect(firstQualities.length).toBeGreaterThan(1);
    expect(firstQualities.every((quality) => quality === "strong")).toBe(false);
  });

  it("keeps every choice and the same order on every check", () => {
    const written = writtenChallengeCaseFixture();
    const ids = choiceIdsByNode(written);

    expect(ids).toStrictEqual(choiceIdsByNode(written));

    expect(ids.map((choices) => choices.toSorted())).toStrictEqual(
      written.nodes.map((node) => node.choices.map((choice) => choice.id).toSorted()),
    );
  });

  it("rejects a metric drawn over several lines, on an opening or a later panel", () => {
    const written = writtenChallengeCaseFixture();
    const [panel] = written.panels;
    const jumped = written.nodes.flatMap((node) => node.choices).find((choice) => choice.timeJump);

    if (!panel || !jumped?.timeJump?.panel) {
      throw new Error("The fixture needs an opening panel and a time jump with a panel");
    }

    const plot = {
      label: "Dose vs. response",
      note: null,
      value: "y |   *\n  | *   *\n  +------ x",
    };

    const table = { label: "Week\nSales", note: null, value: "120" };

    const drawn: WrittenCase = {
      ...written,
      nodes: written.nodes.map((node) => ({
        ...node,
        choices: node.choices.map((choice) =>
          choice === jumped && choice.timeJump?.panel
            ? {
                ...choice,
                timeJump: {
                  ...choice.timeJump,
                  panel: { ...choice.timeJump.panel, metrics: [table] },
                },
              }
            : choice,
        ),
      })),
      panels: [{ ...panel, metrics: [plot] }],
    };

    const checked = checkWrittenChallenge({
      language: "en",
      tables: [],
      variant: "work",
      written: drawn,
    });

    expect(checked.content).toBeNull();

    expect(checked.problems).toStrictEqual([
      expect.stringContaining('"Dose vs. response" runs over several lines'),
      expect.stringContaining('"Week\nSales" runs over several lines'),
      expect.stringContaining("with characters"),
    ]);
  });
});
