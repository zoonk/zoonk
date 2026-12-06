import { findMistakePattern } from "@zoonk/ai/tasks/language/mistake-pattern";
import { prisma } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { mockSession } from "../../_test-utils/mock-session";
import { recordLearnerAnswer } from "../../learner/record-learner-answer";
import { readMistakeSnapshot } from "../../mistakes/mistake-snapshot";
import { getStudyBlockStory } from "../../sessions/get-study-block-story";
import { settleOwedSessionDay } from "../../sessions/settle-owed-session-day";
import { writeLanguageStepEvidence } from "../levels/record-language-evidence";
import { dismissMistakePattern } from "./dismiss-mistake-pattern";
import { findFreshMistakePatternWithDrill } from "./find-fresh-pattern";
import { checkMistakePattern } from "./find-mistake-pattern";
import { getMistakePattern } from "./get-mistake-pattern";
import { practiceMistakePattern } from "./practice-mistake-pattern";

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

function createDrillPattern({
  drill = DRILL,
  goalId,
  userId,
}: {
  drill?: Omit<(typeof DRILL)[number], "translation">[];
  goalId: string;
  userId: string;
}) {
  return prisma.mistakePattern.create({
    data: {
      content: {
        contrast: PATTERN_OUTPUT.contrast,
        drill,
        examples: [],
        rule: PATTERN_OUTPUT.rule,
      },
      goalId,
      kind: "pattern",
      language: "en",
      model: "test",
      promptVersion: "test",
      runId: "test",
      title: "since e for",
      userId,
    },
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

      await prisma.$transaction((tx) =>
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
    const { goal, user } = await languageMistakes(3);

    mockPatternFound();

    await checkMistakePattern({ language: "en", userId: user.id });

    const saved = await prisma.mistakePattern.findFirstOrThrow({ where: { userId: user.id } });

    expect(saved).toMatchObject({
      goalId: goal.id,
      kind: "pattern",
      language: "en",
      title: "since e for",
    });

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

          await prisma.mistake.update({
            data: { attemptId: attempt.id },
            where: { id: mistake.id },
          });

          return attempt;
        }),
      );

      mockPatternFound({ ...PATTERN_OUTPUT, kind });
      await checkMistakePattern({ language: "en", userId: user.id });

      const gaps = await prisma.attempt.findMany({
        select: { id: true },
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

  it("keeps a drill to the questions its answers can be sent back for", async () => {
    const { user } = await languageMistakes(3);
    const drill = Array.from({ length: 12 }, (_, index) => DRILL[index % DRILL.length]!);
    mockPatternFound({ ...PATTERN_OUTPUT, drill });

    await checkMistakePattern({ language: "en", userId: user.id });

    const saved = await prisma.mistakePattern.findFirstOrThrow({ where: { userId: user.id } });

    expect(saved.content).toMatchObject({ drill: drill.slice(0, 10) });
  });

  it("waits for a few new mistakes before checking", async () => {
    const { user } = await languageMistakes(2);

    await checkMistakePattern({ language: "en", userId: user.id });

    expect(findMistakePattern).not.toHaveBeenCalled();
  });

  it("checks 21 eligible mistakes using only the newest 20 and saves their pattern", async () => {
    const { goal, mistakes, user } = await languageMistakes(21);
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

    const saved = await prisma.mistakePattern.findFirstOrThrow({ where: { userId: user.id } });

    expect(saved).toMatchObject({
      goalId: goal.id,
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

    await expect(prisma.mistakePattern.count({ where: { userId: user.id } })).resolves.toBe(1);
  });

  it("drills a pattern once for full Brain Power and marks it practiced", async () => {
    const { goal, user } = await languageGoalFixture();
    mockSession(user.id);

    const pattern = await createDrillPattern({ goalId: goal.id, userId: user.id });

    await expect(getMistakePattern(pattern.id)).resolves.toMatchObject({
      pattern: { drill: DRILL, practiced: false, title: "since e for" },
      status: "ready",
    });

    await expect(
      findFreshMistakePatternWithDrill({ goalId: goal.id, language: "en", userId: user.id }),
    ).resolves.toMatchObject({ id: pattern.id });

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: getDateInTimeZone({ date: new Date(), timeZone: "America/Sao_Paulo" }),
      userId: user.id,
    });

    const block = await studySessionBlockFixture({
      kind: "practice",
      payload: { patternId: pattern.id },
      sessionId: session.id,
    });

    const requestId = crypto.randomUUID();

    const invalid = await practiceMistakePattern({
      input: { answers: ["since"], requestId, timeZone: "America/Sao_Paulo" },
      patternId: pattern.id,
    });

    expect(invalid).toStrictEqual({ status: "invalid" });

    const result = await practiceMistakePattern({
      input: { answers: ["since", "since"], requestId, timeZone: "America/Sao_Paulo" },
      patternId: pattern.id,
    });

    if (result.status !== "ready") {
      throw new Error(`Expected the drill's result, got ${result.status}`);
    }

    expect(result.result).toMatchObject({ correct: 1, total: 2 });
    expect(result.result.brainPower).toBeGreaterThan(0);

    const completed = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });

    expect(completed).toMatchObject({ completedAt: expect.any(Date), status: "completed" });

    await settleOwedSessionDay({
      blockId: block.id,
      sessionId: session.id,
      timeZone: "America/Sao_Paulo",
      userId: user.id,
    });

    await expect(
      getStudyBlockStory({ blockId: block.id, sessionId: session.id }),
    ).resolves.toMatchObject({
      status: "ready",
      story: {
        beats: [
          {
            brainPower: result.result.brainPower,
            correct: result.result.correct,
            kind: "done",
            total: result.result.total,
          },
        ],
        completionId: block.id,
      },
    });

    await practiceMistakePattern({
      input: { answers: ["since", "since"], requestId, timeZone: "America/Sao_Paulo" },
      patternId: pattern.id,
    });

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
    ).resolves.toMatchObject({ completedAt: completed.completedAt, status: "completed" });

    await expect(getMistakePattern(pattern.id)).resolves.toMatchObject({
      pattern: { practiced: true },
    });
  });

  it("reads a drill saved before translations with none", async () => {
    const { goal, user } = await languageGoalFixture();
    mockSession(user.id);

    const drill = DRILL.map(({ translation: _translation, ...question }) => question);
    const pattern = await createDrillPattern({ drill, goalId: goal.id, userId: user.id });

    await expect(getMistakePattern(pattern.id)).resolves.toMatchObject({
      pattern: { drill: drill.map((question) => ({ ...question, translation: "" })) },
      status: "ready",
    });
  });

  it("celebrates the belt and the tenth of Energy a drill reaches, once", async () => {
    const { goal, user } = await languageGoalFixture();
    mockSession(user.id);
    const pattern = await createDrillPattern({ goalId: goal.id, userId: user.id });

    await prisma.userProgress.upsert({
      create: {
        currentEnergy: 79.95,
        lastActiveAt: new Date(),
        totalBrainPower: 2499n,
        userId: user.id,
      },
      update: { currentEnergy: 79.95, lastActiveAt: new Date(), totalBrainPower: 2499n },
      where: { userId: user.id },
    });

    const input = {
      answers: ["since", "since"],
      requestId: crypto.randomUUID(),
      timeZone: "America/Sao_Paulo",
    };

    await expect(practiceMistakePattern({ input, patternId: pattern.id })).resolves.toMatchObject({
      result: {
        ceremony: { key: "yellow", kind: "belt" },
        reached: { energy: 80, level: { color: "yellow", level: 1 } },
      },
    });

    await expect(practiceMistakePattern({ input, patternId: pattern.id })).resolves.toMatchObject({
      result: { ceremony: { key: "yellow" }, reached: { energy: null, level: null } },
    });
  });

  it("dismisses a typos note, once and only for its learner", async () => {
    const { goal, user } = await languageGoalFixture();
    mockSession(user.id);

    const note = await prisma.mistakePattern.create({
      data: {
        content: { contrast: [], drill: [], examples: [], rule: "Só erros de digitação." },
        goalId: goal.id,
        kind: "typos",
        language: "en",
        model: "test",
        promptVersion: "test",
        runId: "test",
        title: "Só erros de digitação",
        userId: user.id,
      },
    });

    await expect(dismissMistakePattern(note.id)).resolves.toStrictEqual({ status: "dismissed" });
    await expect(dismissMistakePattern(note.id)).resolves.toStrictEqual({ status: "dismissed" });

    const saved = await prisma.mistakePattern.findUniqueOrThrow({ where: { id: note.id } });

    expect(saved.dismissedAt).not.toBeNull();

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(dismissMistakePattern(note.id)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("keeps another learner's pattern hidden", async () => {
    const { goal, user } = await languageGoalFixture();

    const pattern = await prisma.mistakePattern.create({
      data: {
        content: { contrast: [], drill: [], examples: [], rule: "" },
        goalId: goal.id,
        kind: "typos",
        language: "en",
        model: "test",
        promptVersion: "test",
        runId: "test",
        title: "Só erros de digitação",
        userId: user.id,
      },
    });

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(getMistakePattern(pattern.id)).resolves.toStrictEqual({ status: "notFound" });
  });
});
