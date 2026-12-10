import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { formatCast } from "../_utils/cast";
import { generateItems } from "./generate-items";
import { withItemRules } from "./item-rules";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./generate-items.prompt.md", () => ({
  default:
    "# Goal{{#practice}}{{/practice}}{{#mock}}\n# Mock{{#wrongPenalty}}, costly{{/wrongPenalty}}{{#usedSituations}}, new{{/usedSituations}}{{/mock}}",
}));

vi.mock("./item-rules", () => ({
  withItemRules: vi.fn(
    (taskPrompt: string) =>
      `${taskPrompt}\n# Rules in {{LEARNER_LANGUAGE}} for {{TARGET_LANGUAGE}}`,
  ),
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const skill = { description: "Write an argumentative essay.", name: "Redação" };

describe(generateItems, () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ drawings: [], items: [] }),
    );
  });

  it("writes an exam's essay with the essay rules alone, without options, field or language lines", async () => {
    const { userPrompt } = await generateItems({
      country: null,
      examFormat: { name: "ENEM", optionCount: 5, style: "ENEM style" },
      format: "essay",
      language: "pt",
      level: "intermediate",
      skill,
    });

    expect(withItemRules).toHaveBeenCalledWith("# Goal", {
      data: false,
      field: false,
      formats: ["essay"],
      language: "pt",
      languageGoal: false,
      mock: false,
      numericEntry: false,
      severalPicks: false,
      usedSituations: false,
    });

    expect(userPrompt).toContain("EXAM: ENEM");
    expect(userPrompt).not.toMatch(/OPTION_COUNT|FIELD|TARGET_LANGUAGE|USED_SITUATIONS/u);
  });

  it("shows the exam's real past questions to match in difficulty, and none without them", async () => {
    const exam = { name: "Cebraspe", optionCount: null, style: "Certo ou errado." };

    const [withPast, without] = await Promise.all([
      generateItems({
        country: null,
        examFormat: {
          ...exam,
          pastQuestions: ["A lei é válida.\nJulgue o item.", "O ato é nulo."],
        },
        format: "trueFalse",
        language: "pt",
        level: "advanced",
        skill,
      }),
      generateItems({
        country: null,
        examFormat: exam,
        format: "trueFalse",
        language: "pt",
        level: "advanced",
        skill,
      }),
    ]);

    expect(withPast.userPrompt).toContain(
      "PAST_QUESTIONS:\n    1. A lei é válida. Julgue o item.\n    2. O ato é nulo.",
    );

    expect(without.userPrompt).not.toContain("PAST_QUESTIONS");
  });

  it("sets a field's multiple-choice questions in it, with the field rule and the option count", async () => {
    const { userPrompt } = await generateItems({
      country: null,
      field: "nursing",
      format: "multipleChoice",
      language: "en",
      level: "beginner",
      skill,
    });

    expect(withItemRules).toHaveBeenCalledWith("# Goal", {
      data: false,
      field: true,
      formats: ["multipleChoice"],
      language: "en",
      languageGoal: false,
      mock: false,
      numericEntry: false,
      severalPicks: false,
      usedSituations: false,
    });

    expect(userPrompt).toContain("OPTION_COUNT: 4");
    expect(userPrompt).toContain("FIELD: nursing");
  });

  it("asks an exam's several picks and its answer box only when the exam asks that way", async () => {
    const jee = { name: "JEE Advanced", optionCount: 4, style: "JEE style" };

    const picks = await generateItems({
      country: null,
      examFormat: { ...jee, select: "all" },
      format: "multipleChoice",
      language: "en",
      level: "advanced",
      skill,
    });

    expect(withItemRules).toHaveBeenLastCalledWith("# Goal", {
      data: false,
      field: false,
      formats: ["multipleChoice"],
      language: "en",
      languageGoal: false,
      mock: false,
      numericEntry: false,
      severalPicks: true,
      usedSituations: false,
    });

    expect(picks.userPrompt).toContain("SELECT: all");
    expect(picks.userPrompt).not.toContain("ENTRY");

    const integer = await generateItems({
      country: null,
      examFormat: { ...jee, entry: { kind: "integer", places: null }, select: "all" },
      format: "numeric",
      language: "en",
      level: "advanced",
      skill,
    });

    expect(withItemRules).toHaveBeenLastCalledWith("# Goal", {
      data: false,
      field: false,
      formats: ["numeric"],
      language: "en",
      languageGoal: false,
      mock: false,
      numericEntry: true,
      severalPicks: false,
      usedSituations: false,
    });

    expect(integer.userPrompt).toContain("ENTRY: integer");
    expect(integer.userPrompt).not.toMatch(/SELECT|OPTION_COUNT/u);

    const single = await generateItems({
      country: null,
      examFormat: { ...jee, entry: { kind: "number", places: null }, select: 1 },
      format: "multipleChoice",
      language: "en",
      level: "advanced",
      skill,
    });

    expect(single.userPrompt).not.toMatch(/SELECT|ENTRY/u);
  });

  it("lists the skill's used situations with their rule, and draws another cast than a skill without them", async () => {
    const { userPrompt } = await generateItems({
      country: null,
      format: "multipleChoice",
      language: "en",
      level: "intermediate",
      skill,
      usedSituations: ["Ana splits a bill.", "A shop raises prices twice."],
    });

    expect(withItemRules).toHaveBeenCalledWith(
      "# Goal",
      expect.objectContaining({ usedSituations: true }),
    );

    expect(userPrompt).toContain(
      "USED_SITUATIONS:\n      - Ana splits a bill.\n      - A shop raises prices twice.",
    );

    expect(userPrompt).not.toContain(
      formatCast({ country: null, language: "en", seed: `${skill.name}:multipleChoice` }),
    );
  });

  it("writes a mock to the exam's difficulty and scoring instead of the lesson level", async () => {
    const exam = { name: "Cebraspe", style: "Certo ou errado.", wrongPenalty: 1 };

    const mock = await generateItems({
      country: null,
      examFormat: exam,
      format: "trueFalse",
      language: "pt",
      level: "beginner",
      purpose: "mock",
      skill,
      usedSituations: ["Fábio pediu uma informação."],
    });

    expect(withItemRules).toHaveBeenLastCalledWith(
      "# Goal\n# Mock, costly, new",
      expect.objectContaining({ mock: true, usedSituations: true }),
    );

    expect(mock.userPrompt).toContain("WRONG_ANSWER_COST: 100% of a right answer's points");
    expect(mock.userPrompt).not.toContain("LEVEL");

    expect(generateText).toHaveBeenLastCalledWith(
      expect.objectContaining({ model: "openai/gpt-6.2-sol" }),
    );

    const practice = await generateItems({
      country: null,
      examFormat: exam,
      format: "trueFalse",
      language: "pt",
      level: "beginner",
      skill,
    });

    expect(withItemRules).toHaveBeenLastCalledWith(
      "# Goal",
      expect.objectContaining({ mock: false }),
    );

    expect(practice.userPrompt).toContain("LEVEL: beginner");

    expect(generateText).toHaveBeenLastCalledWith(
      expect.objectContaining({ model: "openai/gpt-6.1-terra" }),
    );

    expect(practice.userPrompt).not.toContain("WRONG_ANSWER_COST");
  });

  it("keeps the level for a mock without an exam, the only measure of its difficulty", async () => {
    const { userPrompt } = await generateItems({
      country: null,
      format: "multipleChoice",
      language: "en",
      level: "advanced",
      purpose: "mock",
      skill,
    });

    expect(withItemRules).toHaveBeenLastCalledWith("# Goal\n# Mock", expect.anything());
    expect(userPrompt).toContain("LEVEL: advanced");
  });

  it("sends the drawings a first call asks for back as requests, and its questions with none", async () => {
    const question = {
      context: null,
      difficulty: "easy",
      fixedOrder: false,
      format: "multipleChoice",
      image: null,
      options: [],
      question: "Which is colder?",
    };

    const request = { kind: "chart", reading: "The coldest month" };

    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({
        drawings: [request, { kind: "plot", reading: " " }],
        items: [question],
      }),
    );

    const { data } = await generateItems({
      country: null,
      format: "multipleChoice",
      language: "en",
      level: "beginner",
      skill,
    });

    expect(data).toStrictEqual({ items: [{ ...question, visual: null }], requests: [request] });
  });

  it("writes the questions a request asked for, one per reading, with that drawing's rules and no picture", async () => {
    const visual = { events: [], kind: "timeline", title: "Brazil, 1985–1988" };

    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({
        items: [{ format: "trueFalse", isTrue: true, statement: "S", visual }],
      }),
    );

    const { data, userPrompt } = await generateItems({
      count: 4,
      country: null,
      drawing: { family: "timeline", readings: ["What came first", "What came last"] },
      format: "trueFalse",
      language: "en",
      level: "beginner",
      skill,
    });

    expect(withItemRules).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ drawing: "timeline" }),
    );

    expect(userPrompt).toContain(
      "COUNT: 2\n    DRAWING: timeline\n    READINGS:\n    - What came first\n    - What came last",
    );

    expect(data).toStrictEqual({
      items: [{ format: "trueFalse", image: null, isTrue: true, statement: "S", visual }],
      requests: [],
    });
  });
});
