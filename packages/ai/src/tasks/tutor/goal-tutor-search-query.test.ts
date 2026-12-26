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

const PERSONAL = ["BNDES", "Marcelo", "鈴木"];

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

  it("sends the subject's words in any language, without the personal ones", async () => {
    await expect(
      build([
        "Chevron deference Loper Bright Supreme Court 2024",
        "gesetzlicher Mindestlohn Deutschland 2026 Marcelo",
        "最低賃金 鈴木 厚生労働省 2026",
      ]),
    ).resolves.toStrictEqual([
      "Chevron deference Loper Bright Supreme Court 2024",
      "gesetzlicher Mindestlohn Deutschland 2026",
      "最低賃金 厚生労働省 2026",
    ]);
  });

  it("never sends the account's names, an email or a long number, whatever the check says", async () => {
    judgeWith([]);

    await expect(
      build(
        [
          "Sofia ALBUQUERQUE marta.reis@example.com 85031204567 ＳＯＦＩＡ honorários",
          "美咲さん 賃金",
        ],
        { learnerNames: ["Sofia Albuquerque", "佐藤美咲"] },
      ),
    ).resolves.toStrictEqual(["honorários", "賃金"]);
  });

  it("holds back an email, a name and a personal word the public text also has", async () => {
    const course = { ...PLAN.course, title: "Sofia works at BNDES, sofia@example.com" };

    await expect(
      build(["Sofia sofia@example.com BNDES honorários"], { contextSnapshot: { ...PLAN, course } }),
    ).resolves.toStrictEqual(["honorários"]);
  });

  it("shows the check the private text the model read", async () => {
    const mistakes = [
      { answer: "I work at Target.", correctAnswer: null, question: "?", skill: null },
    ];

    await build(["Target minimum wage"], {
      contextSnapshot: { ...PLAN, mistakes } as unknown as PlanScopeContext,
    });

    expect(vi.mocked(evaluateQuestions).mock.lastCall?.[0].input.CONTEXT).toContain(
      "I work at Target.",
    );
  });

  it("tells a law's number from a phone or an ID", async () => {
    judgeWith([]);

    await expect(
      build(["Lei 14.133/2021 8906/1994, 123.456.789-09 98765-4321 98765/4321 ADI 1194"]),
    ).resolves.toStrictEqual(["Lei 14.133/2021 8906/1994, ADI 1194"]);
  });

  it("sends only the public text's words when the check fails or is late", async () => {
    vi.useFakeTimers();
    vi.mocked(evaluateQuestions).mockRejectedValueOnce(new Error("Gateway unavailable"));

    await expect(build(["honorários BNDES Caixa"])).resolves.toStrictEqual(["honorários"]);

    vi.mocked(evaluateQuestions).mockReturnValueOnce(
      new Promise(() => {
        // Never answers.
      }),
    );

    const late = build(["honorários BNDES Caixa"]);
    await vi.advanceTimersByTimeAsync(3000);

    await expect(late).resolves.toStrictEqual(["honorários"]);
  });

  // A question saved before its text was marked counts as private.
  it.each([true, undefined])(
    "checks a course's words when its text is private: %s",
    async (privateContent) => {
      judgeWith(["Advocacia"]);

      await expect(
        build(["Advocacia STF"], { contextSnapshot: { ...PLAN, privateContent } }),
      ).resolves.toStrictEqual(["STF"]);
    },
  );

  it("sends at most three queries of up to 200 characters, each once, and none left without words", async () => {
    const long = Array.from({ length: 30 }, () => "súmula").join(" ");

    await expect(build(["BNDES 2026", "STF", "stf", "TST"])).resolves.toStrictEqual(["STF"]);

    await expect(build([long])).resolves.toStrictEqual([
      Array.from({ length: 28 }, () => "súmula").join(" "),
    ]);
  });
});
