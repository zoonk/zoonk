import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { getWritingGrader, gradeWritingEvidence } from "./grade-essay";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("../_utils/address-form.prompt.md", () => ({
  default: "{{#neutral}}Neutral address.{{/neutral}}",
}));

vi.mock("../_utils/regional-forms.prompt.md", () => ({ default: "Regional forms." }));

vi.mock("./grade-essay.prompt.md", async () => {
  const { readFile } = await import("node:fs/promises");
  const prompt = await readFile(new URL("grade-essay.prompt.md", import.meta.url), "utf8");
  return { default: prompt };
});

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const evidence = {
  awards: [],
  criteria: [],
  elements: [],
  errors: [],
  limits: [],
  nextStep: null,
  onTopicQuote: null,
  zeroKind: null,
  zeroQuote: null,
};

const sheet = {
  conventions: ["A source named without a reason earns nothing."],
  criteria: [{ id: "argument", text: "Argument" }],
  limits: [{ criteria: ["argument"], max: 2, text: "A conditional proposal earns at most 2." }],
  rows: [
    {
      awards: [
        { points: 0, text: "No argument." },
        { count: 2, points: 4, text: "A developed argument with two reasons." },
      ],
      criterionId: "argument",
      text: "Argument",
    },
  ],
  zeroing: [{ kinds: ["offTopic"], text: "An answer on another subject." }],
};

const input = {
  context: null,
  keyPoints: [],
  language: "pt",
  question: "Escreva sobre o tema.",
  text: "O tema é relevante.",
};

async function readSchema() {
  const output = vi.mocked(generateText).mock.lastCall?.[0].output;
  const format = await output?.responseFormat;
  return JSON.stringify(format?.type === "json" ? format.schema : null);
}

describe(gradeWritingEvidence, () => {
  beforeEach(() => {
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult(evidence));
  });

  it("asks for counted parts, limits and an off-topic zero when the sheet has them", async () => {
    const grade = await gradeWritingEvidence({ ...input, ...sheet });
    const schema = await readSchema();

    expect(getWritingGrader().promptVersion).toBe(grade.provenance?.promptVersion);
    expect(grade.systemPrompt).not.toContain("{{");
    expect(grade.systemPrompt).toContain("## Counted parts");
    expect(grade.systemPrompt).toContain("## Limits");
    expect(grade.systemPrompt).toContain("## Zero");
    expect(grade.userPrompt).toContain("O tema é relevante.");
    expect(grade.userPrompt).toContain('"row":0');
    expect(grade.userPrompt).toContain('"award":1,"count":2,"points":4');
    expect(grade.userPrompt).toContain("A conditional proposal earns at most 2.");
    expect(grade.userPrompt).toContain("A source named without a reason earns nothing.");
    expect(grade.userPrompt).toContain("An answer on another subject.");
    expect(schema).toContain('"elements"');
    expect(schema).not.toContain('"part"');
    expect(schema).toContain('"limits"');
    expect(schema).toContain('"onTopicQuote"');
    expect(schema).toContain('"enum":["offTopic"]');
    expect(schema).toContain("exact passage");
  });

  it("leaves out what a sheet with no counts, limits or zero the grader names can't use", async () => {
    const grade = await gradeWritingEvidence({
      ...input,
      conventions: [],
      criteria: sheet.criteria,
      limits: [],
      rows: [{ ...sheet.rows[0]!, awards: [{ points: 0, text: "No argument." }] }],
      zeroing: [{ kinds: ["blank"], text: "A blank answer." }],
    });

    const schema = await readSchema();

    expect(grade.provenance?.promptVersion).toBe(getWritingGrader().promptVersion);
    expect(grade.systemPrompt).not.toContain("{{");
    expect(grade.systemPrompt).not.toContain("## Counted parts");
    expect(grade.systemPrompt).not.toContain("## Limits");
    expect(grade.systemPrompt).not.toContain("## Zero");
    expect(grade.userPrompt).not.toContain("LIMITS");
    expect(grade.userPrompt).not.toContain("ZEROING");
    expect(schema).not.toContain('"elements"');
    expect(schema).not.toContain('"limits"');
    expect(schema).not.toContain('"onTopicQuote"');
    expect(schema).not.toContain('"zeroKind"');

    expect(grade.data).toMatchObject({
      elements: [],
      limits: [],
      onTopicQuote: null,
      zeroKind: null,
      zeroQuote: null,
    });
  });

  it("asks which counted part a passage shows only when a counted row lists parts", async () => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ ...evidence, elements: [{ quote: "relevante", row: 0 }] }),
    );

    const rows = [
      { ...sheet.rows[0]!, parts: [{ id: "cause", text: "A cause" }] },
      { ...sheet.rows[0]!, criterionId: "other" },
    ];

    await gradeWritingEvidence({ ...input, ...sheet, rows });
    const withParts = await readSchema();
    const grade = await gradeWritingEvidence({ ...input, ...sheet });
    const withoutParts = await readSchema();

    expect(withParts).toContain('"part"');
    expect(withoutParts).not.toContain('"part"');
    expect(grade.data.elements).toStrictEqual([{ part: null, quote: "relevante", row: 0 }]);
  });
});
