import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type PlanScopeContext } from "../lessons/lesson-question-context";
import { type GoalTutorSearchSources, buildSearchQueries } from "./goal-tutor-search-query";

vi.mock("@zoonk/utils/logger", () => ({ logWarning: vi.fn() }));
vi.mock("./goal-tutor-search-words.prompt.md", () => ({ default: "{{WORD}}" }));
vi.mock("../../evaluate/evaluate-questions", () => ({ evaluateQuestions: vi.fn() }));

const PLAN = {
  challenges: [],
  course: {
    description: null,
    levels: [{ chapters: ["Honorários advocatícios"], inPlan: true, level: "beginner" }],
    targetLanguage: null,
    title: "Estatuto da Advocacia",
  },
  exam: null,
  goal: {
    cutoff: null,
    kind: "learn",
    target: "Jurídico da Petrobras",
    targetDate: null,
    title: "Passar na OAB",
  },
  language: "pt",
  mistakes: [],
  privateContent: false,
  scope: { kind: "plan" },
  setup: null,
  stage: null,
  today: null,
  version: 1,
} satisfies PlanScopeContext;

const SOFIA = {
  contextSnapshot: PLAN,
  earlierMessages: [],
  learnerMemory: ["Mora em Niterói"],
  learnerNames: ["Sofia Albuquerque", "sofia_alb"],
  message: "trabalho no BNDES com o Marcelo e ganho 5.300, posso ficar com os honorários?",
} satisfies GoalTutorSearchSources;

const PERSONAL = ["BNDES", "Marcelo", "Petrobras", "Niterói", "niteroiense", "5.300", "鈴木"];

function readWord({ instructions }: { instructions?: unknown }): string {
  return typeof instructions === "string" ? instructions : "";
}

function judgeWith(personal: readonly string[]) {
  vi.mocked(evaluateQuestions).mockImplementation(async ({ questions }) => {
    const answers = Object.fromEntries(
      Object.entries(questions).map(([name, question]) => [
        name,
        { probability: personal.includes(readWord(question)) ? 0.98 : 0.02 },
      ]),
    );

    return { answers } as unknown as Awaited<ReturnType<typeof evaluateQuestions>>;
  });
}

function getJudgedWords(): string[] {
  const questions = vi.mocked(evaluateQuestions).mock.lastCall?.[0].questions ?? {};
  return Object.values(questions).map((question) => readWord(question));
}

function build(queries: string[], sources: Partial<GoalTutorSearchSources> = {}) {
  return buildSearchQueries({ ...SOFIA, ...sources, queries });
}

describe(buildSearchQueries, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    judgeWith(PERSONAL);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends the words the learner never wrote without checking them", async () => {
    const queries = [
      "Chevron deference Loper Bright Supreme Court 2024",
      "gesetzlicher Mindestlohn Deutschland 2026 2027",
      "最低賃金 厚生労働省 2026",
    ];

    await expect(build(queries, { message: "?" })).resolves.toStrictEqual(queries);
    expect(evaluateQuestions).not.toHaveBeenCalled();
  });

  it("sends a word the learner wrote unless it's personal", async () => {
    await expect(
      build(["posso honorários BNDES Marcelo Petrobras Niterói 5.300 ADI 1194"]),
    ).resolves.toStrictEqual(["posso honorários ADI 1194"]);
  });

  it("checks what's like a learner's word: an inflection, a part of it, one joined to others", async () => {
    await build(["niteroiense 鈴木 Marcelos BND 5300 STF"], {
      message: "上司の鈴木さんと残業。 Marcelo, BNDES, 5.300",
    });

    expect(getJudgedWords()).toStrictEqual(["niteroiense", "鈴木", "Marcelos", "BND", "5300"]);
  });

  it("never sends the account's names, an email or a long number, whatever the check says", async () => {
    judgeWith([]);

    await expect(
      build(["Sofia ALBUQUERQUE marta.reis@example.com reis 85031204567 honorários"], {
        message: "sou a Sofia, marta.reis@example.com, CPF 85031204567",
      }),
    ).resolves.toStrictEqual(["honorários"]);
  });

  it("sends none of the learner's words when the check fails or is late", async () => {
    vi.useFakeTimers();
    vi.mocked(evaluateQuestions).mockRejectedValueOnce(new Error("Gateway unavailable"));

    await expect(build(["posso BNDES STF ADI 1194"])).resolves.toStrictEqual(["STF ADI 1194"]);

    vi.mocked(evaluateQuestions).mockReturnValueOnce(
      new Promise(() => {
        // Never answers.
      }),
    );

    const late = build(["posso BNDES STF ADI 1194"]);
    await vi.advanceTimersByTimeAsync(3000);

    await expect(late).resolves.toStrictEqual(["STF ADI 1194"]);
  });

  it("doesn't check the words of a public course", async () => {
    await build(["Advocacia"]);

    expect(evaluateQuestions).not.toHaveBeenCalled();
  });

  // A question saved before its text was marked counts as private.
  it.each([true, undefined])(
    "checks a course's words when its text is private: %s",
    async (privateContent) => {
      await build(["Advocacia"], { contextSnapshot: { ...PLAN, privateContent } });

      expect(getJudgedWords()).toStrictEqual(["Advocacia"]);
    },
  );

  it("sends at most three queries of up to 200 characters, each once, and none left without words", async () => {
    const long = Array.from({ length: 30 }, () => "súmula").join(" ");

    await expect(build(["BNDES 2026", "STF", "stf", long, "TST", "STJ"])).resolves.toStrictEqual([
      "STF",
      Array.from({ length: 28 }, () => "súmula").join(" "),
      "TST",
    ]);
  });
});
