import { findMistakePattern } from "@zoonk/ai/tasks/language/mistake-pattern";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { recordLearnerAnswer } from "../../learner/_test-utils/record-answer";
import { readMistakeSnapshot } from "../../mistakes/mistake-snapshot";
import { writeLanguageStepEvidence } from "../levels/record-language-evidence";
import { checkMistakePattern } from "./find-mistake-pattern";

const DRILL = [
  {
    answer: "since",
    feedback: "Quando começou.",
    options: ["since", "for", "from"],
    sentence: "I've lived here ___ 2020.",
    translation: "Moro aqui desde 2020.",
  },
  {
    answer: "for",
    feedback: "Quanto tempo.",
    options: ["since", "for", "from"],
    sentence: "I've lived here ___ six years.",
    translation: "Moro aqui há seis anos.",
  },
];

const PATTERN_OUTPUT = {
  contrast: [{ example: "since 2020", label: "since + quando começou" }],
  drill: DRILL,
  kind: "pattern" as const,
  mistakeNumbers: [1, 3],
  rule: "Começou no passado e continua? Use have + particípio.",
  title: "since e for",
};

async function languageMistakes(count: number) {
  const setup = await languageGoalFixture();
  const [lesson] = setup.lessons;

  if (!lesson) {
    throw new Error("No lesson");
  }

  const now = Date.now();

  const mistakes = await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const step = await libraryStepFixture({
        kind: "typedAnswer",
        lessonId: lesson.id,
        position: index,
      });

      return mistakeFixture({
        createdAt: new Date(now - (count - index) * 60_000),
        snapshot: {
          answer: `I live here since 20${20 + index}`,
          correctAnswer: `I've lived here since 20${20 + index}`,
          format: "typedAnswer",
          question: "Moro aqui desde…",
        },
        stepId: step.id,
        userId: setup.user.id,
      });
    }),
  );

  return { ...setup, mistakes };
}

function mockPatternFound(
  data:
    | typeof PATTERN_OUTPUT
    | (Omit<typeof PATTERN_OUTPUT, "kind"> & { kind: "typos" }) = PATTERN_OUTPUT,
) {
  vi.mocked(findMistakePattern).mockResolvedValue({
    data,
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "m",
      promptVersion: "v",
      provider: "p",
      requestedModel: "m",
      runId: "r",
      usage: {},
    },
    systemPrompt: "",
    usage: undefined as never,
    userPrompt: "",
  });
}

describe(writeLanguageStepEvidence, () => {
  it.each([
    [3, "wrong", [{ input: { language: "en" }, key: "en", kind: "findMistakePattern" }]],
    [3, "right", []],
    [2, "wrong", []],
    [22, "wrong", []],
  ])(
    "owes a look for a pattern only at every third new mistake: %i mistakes, then a %s answer",
    async (count, answer, owed) => {
      const { user } = await languageMistakes(count);
      const isCorrect = answer === "right";

      await db.transaction((tx) =>
        writeLanguageStepEvidence(tx, {
          isCorrect,
          skill: {
            evidence: { ceiling: 1, correct: isCorrect ? 1 : 0, total: 1 },
            language: "en",
            skill: "reading",
            startScore: 0,
            userId: user.id,
          },
          word: null,
        }),
      );

      await expect(listOwed(user.id)).resolves.toStrictEqual(owed);
    },
  );
});

describe("mistake patterns", () => {
  it("checks every third new mistake and saves the pattern it finds", async () => {
    const { user } = await languageMistakes(3);

    mockPatternFound();

    await checkMistakePattern({ language: "en", userId: user.id });

    const saved = foundRow(
      await db.query.mistakePatterns.findFirst({ where: { userId: user.id } }),
    );

    expect(saved).toMatchObject({ kind: "pattern", language: "en", title: "since e for" });

    expect(saved.mistakeIds).toHaveLength(2);

    expect(findMistakePattern).toHaveBeenCalledWith(
      expect.objectContaining({ learnerLanguage: "pt" }),
    );
  });

  it.each(["pattern", "typos"] as const)(
    "only transfers linked, non-typo writing causes: %s",
    async (kind) => {
      const { mistakes, user } = await languageMistakes(3);

      const attempts = await Promise.all(
        mistakes.map(async (mistake) => {
          const attempt = await attemptFixture({
            isCorrect: false,
            stepId: mistake.stepId,
            targetLanguage: "en",
            userId: user.id,
          });

          await db
            .update(tables.mistakes)
            .set({ attemptId: attempt.id })
            .where(eq(tables.mistakes.id, mistake.id));

          return attempt;
        }),
      );

      mockPatternFound({ ...PATTERN_OUTPUT, kind });
      await checkMistakePattern({ language: "en", userId: user.id });

      const gaps = await db.query.attempts.findMany({
        columns: { id: true },
        where: { cause: "gap", userId: user.id },
      });

      expect(new Set(gaps.map(({ id }) => id))).toStrictEqual(
        new Set(kind === "pattern" ? [attempts[0]?.id, attempts[2]?.id] : []),
      );

      const [linked] = mistakes;

      if (!linked) {
        throw new Error("Expected a linked mistake");
      }

      const snapshot = readMistakeSnapshot(linked.snapshot);

      const later = await recordLearnerAnswer({
        answer: { text: snapshot.answer ?? "" },
        graded: { durationMs: 10_000, isCorrect: false },
        language: "pt",
        mistake: { questionText: snapshot.question, snapshot },
        practicedMistakeId: linked.id,
        purpose: "learning",
        stepId: linked.stepId,
        targetLanguage: "en",
        timeZone: "UTC",
        userId: user.id,
      });

      expect(later.attempt).toMatchObject({
        cause: kind === "pattern" ? "gap" : null,
        evidence: "replay",
      });
    },
  );

  it("keeps a rule to five new questions, each with an id to be answered by", async () => {
    const { user } = await languageMistakes(3);
    const drill = Array.from({ length: 12 }, (_, index) => DRILL[index % DRILL.length]!);
    mockPatternFound({ ...PATTERN_OUTPUT, drill });

    await checkMistakePattern({ language: "en", userId: user.id });

    const saved = foundRow(
      await db.query.mistakePatterns.findFirst({ where: { userId: user.id } }),
    );

    expect(saved.content).toMatchObject({
      drill: drill
        .slice(0, 5)
        .map((question) => ({ ...question, asked: false, id: expect.any(String) })),
    });
  });

  it("waits for a few new mistakes before checking", async () => {
    const { user } = await languageMistakes(2);

    await checkMistakePattern({ language: "en", userId: user.id });

    expect(findMistakePattern).not.toHaveBeenCalled();
  });

  it("checks 21 eligible mistakes using only the newest 20 and saves their pattern", async () => {
    const { mistakes, user } = await languageMistakes(21);
    mockPatternFound();

    await checkMistakePattern({ language: "en", userId: user.id });

    expect(findMistakePattern).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        mistakes: mistakes
          .slice(-20)
          .toReversed()
          .map((mistake) => mistake.snapshot),
        targetLanguage: "en",
      }),
    );

    const saved = foundRow(
      await db.query.mistakePatterns.findFirst({ where: { userId: user.id } }),
    );

    expect(saved).toMatchObject({
      kind: "pattern",
      mistakeIds: [mistakes[20]?.id, mistakes[18]?.id],
      title: PATTERN_OUTPUT.title,
    });
  });

  it("checks every mistake since the last pattern when asks for several checks ran as one", async () => {
    const { user } = await languageMistakes(4);
    mockPatternFound();

    await checkMistakePattern({ language: "en", userId: user.id });

    expect(findMistakePattern).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ mistakes: expect.arrayContaining([expect.anything()]) }),
    );

    await expect(
      db.$count(tables.mistakePatterns, eq(tables.mistakePatterns.userId, user.id)),
    ).resolves.toBe(1);
  });
});
