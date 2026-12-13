import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { withItemRules } from "./item-rules";
import { writeItemSet } from "./write-item-set";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./write-item-set.prompt.md", () => ({
  default:
    "# Set{{#plain}}\n- Text, case or a request.{{/plain}}{{#drawn}}\n- The drawing.\n{{DRAWING_RULES}}\n{{/drawn}}{{#usedTitles}}\n- Another subject.{{/usedTitles}}",
}));

vi.mock("./item-rules", () => ({
  visualFamilyRule: vi.fn((family: string) => `- Draw a ${family}.`),
  withItemRules: vi.fn(
    (taskPrompt: string) =>
      `${taskPrompt}\n# Rules in {{LEARNER_LANGUAGE}} for {{TARGET_LANGUAGE}}`,
  ),
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const SKILLS = [
  { description: "Infer what a text implies.", level: "intermediate" as const, name: "Inference" },
  { description: "Find a text's main idea.", level: "intermediate" as const, name: "Main idea" },
];

describe(writeItemSet, () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ set: { kind: "text", questions: [], text: "", title: null } }),
    );
  });

  it("writes Cebraspe statements on a shared text with the item rules and no picture rules", async () => {
    await writeItemSet({
      country: null,
      examFormat: { name: "Cebraspe", style: "Certo ou errado" },
      format: "trueFalse",
      language: "pt",
      questionCount: 9,
      skills: SKILLS,
    });

    expect(withItemRules).toHaveBeenCalledWith("# Set\n- Text, case or a request.", {
      field: false,
      formats: ["trueFalse"],
      language: "pt",
      languageGoal: false,
      pictures: false,
      sources: false,
      usedSituations: false,
    });
  });

  it("gives an exam's option count, and the titles and situations the skills already use with their rules", async () => {
    await writeItemSet({
      country: null,
      examFormat: { name: "ENEM", optionCount: 5, style: "ENEM style" },
      format: "multipleChoice",
      language: "pt",
      questionCount: 3,
      skills: SKILLS.map((skill, index) =>
        index === 0 ? { ...skill, usedSituations: ["Um bairro sem ônibus à noite."] } : skill,
      ),
      usedTitles: ["A biblioteca de domingo", "O rio da cidade"],
    });

    expect(withItemRules).toHaveBeenCalledWith(
      "# Set\n- Text, case or a request.\n- Another subject.",
      expect.objectContaining({ usedSituations: true }),
    );
  });

  it("returns a text set as written, with no drawing, or the drawing a chart set asks for", async () => {
    const params = {
      country: null,
      examFormat: null,
      format: "multipleChoice" as const,
      language: "en",
      questionCount: 3,
      skills: SKILLS,
    };

    const text = await writeItemSet(params);

    expect(text.data).toStrictEqual({
      request: null,
      set: { kind: "text", questions: [], text: "", title: null, visual: null },
    });

    const request = { kind: "timeline" as const, reading: "Which came first" };
    vi.mocked(generateText).mockResolvedValueOnce(createGenerateTextResult({ set: request }));

    await expect(writeItemSet(params)).resolves.toMatchObject({ data: { request, set: null } });
  });

  it("writes a chart set around the drawing its first call asked for, with that drawing's rules alone", async () => {
    const visual = { events: [], kind: "timeline", title: "Redemocratization" };

    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({ questions: [], text: "", title: null, visual }),
    );

    const { data } = await writeItemSet({
      country: null,
      drawing: { family: "timeline", reading: "Which came first" },
      examFormat: null,
      format: "multipleChoice",
      language: "en",
      questionCount: 3,
      skills: SKILLS,
    });

    expect(data).toStrictEqual({
      request: null,
      set: { kind: "chart", questions: [], text: "", title: null, visual },
    });
  });
});
