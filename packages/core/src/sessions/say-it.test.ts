import { transcribeWithAzureSpeech } from "@zoonk/ai/tasks/language/azure-speech-transcript";
import { explainSpokenAnswer } from "@zoonk/ai/tasks/language/explain-spoken-answer";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { judgeHears } from "../_test-utils/pronunciation-judge";
import { gradingTranscriptions } from "../_test-utils/transcriptions";
import { asStoredJson } from "../_utils/stored-json";
import { trackServerEvent } from "../analytics/server";
import { findPlayableStepRows } from "../lesson-player/_utils/lesson-rows";
import { loadPlayableSteps } from "../lesson-player/_utils/load-playable-steps";
import { gradeSpokenAnswer } from "../library/language/grade-spoken-answer";
import { answerStudyQuestion } from "./answer-study-question";
import { readBlockPayload, toBlockPayload } from "./block-payload";
import { getStudyBlock } from "./get-study-block";
import { answerSayItListening } from "./say-it-listening";

vi.mock("@zoonk/ai/tasks/language/azure-speech-transcript", () => ({
  transcribeWithAzureSpeech: vi.fn(async () => null),
}));

const AUDIO = { bytes: ONE_SECOND_RECORDING, mediaType: "audio/webm" };
const DAY_MS = 86_400_000;

function heard(text: string) {
  return {
    data: { text },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-transcribe",
      promptVersion: "test",
      provider: "openai",
      requestedModel: "openai/gpt-transcribe",
      runId: crypto.randomUUID(),
      usage: {},
    },
  };
}

async function spokenScreen({ sentenceText, skillId }: { sentenceText: string; skillId: string }) {
  const { sentence, steps } = await languageLessonFixture({ sentenceText });
  const step = steps.find((candidate) => candidate.kind === "spokenAnswer");

  if (!step) {
    throw new Error("The language lesson fixture has no speaking screen");
  }

  await db.update(tables.steps).set({ skillId }).where(eq(tables.steps.id, step.id));
  return { sentence, stepId: step.id };
}

async function learner({ focus = "conversation" }: { focus?: LanguageFocus } = {}) {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

  const goal = await goalFixture({
    details: { languageFocus: focus },
    kind: "language",
    targetLanguage: "en",
    userId: user.id,
  });

  return { goal, skill, user };
}

async function practiceWithSayIt() {
  const { goal, skill, user } = await learner();
  const screen = await spokenScreen({ sentenceText: "How much is the rent?", skillId: skill.id });

  const [items] = await Promise.all([
    Promise.all(Array.from({ length: 4 }, () => itemFixture({ skillId: skill.id }))),
    attemptFixture({
      answeredAt: new Date(Date.now() - DAY_MS),
      isCorrect: false,
      skillId: skill.id,
      stepId: screen.stepId,
      userId: user.id,
    }),
  ]);

  const itemIds = items.map((item) => item.id);
  const rows = await findPlayableStepRows({ stepIds: [screen.stepId], userId: user.id });
  const [row] = rows;
  const steps = row ? await loadPlayableSteps({ lesson: row.lesson, rows }) : [];
  const step = steps.find((candidate) => candidate.id === screen.stepId);

  const replay =
    row && step
      ? {
          language: row.lesson.language,
          lessonId: row.lessonId,
          level: row.lesson.level,
          step,
          targetLanguage: row.lesson.targetLanguage,
        }
      : null;

  if (!replay || replay.step.kind !== "spokenAnswer") {
    throw new Error("Expected the stored speaking screen");
  }

  const payload = toBlockPayload({
    itemIds,
    sayIt: {
      lesson: z.json().parse(asStoredJson({ ...replay, step: replay.step })),
      replacesItemIds: itemIds.slice(2),
      skillId: skill.id,
      source: "missed",
    },
    skillIds: [skill.id],
  });

  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

  const block = await studySessionBlockFixture({
    estimatedMinutes: 6,
    kind: "practice",
    payload,
    sessionId: session.id,
    startedAt: new Date(),
    status: "active",
  });

  mockSession(user.id);
  return { block, goal, itemIds, screen, session, skill, user };
}

function countAssist(userId: string) {
  return db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId }));
}

describe("answering a say-it", () => {
  it("keeps the questions it replaces in the block for apps that don't know it", async () => {
    const { block, itemIds, screen, session } = await practiceWithSayIt();
    const { sayIt } = readBlockPayload(block);

    expect(sayIt?.replacesItemIds).toStrictEqual(itemIds.slice(2));
    expect(readBlockPayload(block).itemIds).toStrictEqual(itemIds);
    expect(block.estimatedMinutes).toBe(6);

    const read = await getStudyBlock({ blockId: block.id, sessionId: session.id });

    expect(read).toMatchObject({
      detail: {
        questions: itemIds.map((itemId) => ({ itemId })),
        sayIt: {
          answered: null,
          lesson: {
            step: {
              id: screen.stepId,
              listening: {
                wordBankOptions: expect.arrayContaining([
                  expect.objectContaining({ tileWord: "quanto", word: "Quanto" }),
                  expect.objectContaining({ tileWord: "aluguel", word: "aluguel?" }),
                ]),
              },
            },
          },
          replacesItemIds: itemIds.slice(2),
        },
      },
      status: "ready",
    });
  });

  it("keeps typed work on a second client once any replaced question was answered", async () => {
    const { block, itemIds, screen, session, user } = await practiceWithSayIt();

    await expect(
      answerStudyQuestion({
        blockId: block.id,
        input: {
          answer: { selectedIndex: 0 },
          durationMs: 1000,
          itemId: itemIds[2]!,
          timeZone: "UTC",
        },
        sessionId: session.id,
      }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      getStudyBlock({ blockId: block.id, sessionId: session.id }),
    ).resolves.toMatchObject({ detail: { block: { answered: 1 }, sayIt: null }, status: "ready" });

    await expect(
      gradeSpokenAnswer({
        audio: AUDIO,
        fields: {
          attemptId: crypto.randomUUID(),
          blockId: block.id,
          durationMs: 2400,
          studySessionId: session.id,
          timeZone: "UTC",
        },
        stepId: screen.stepId,
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(countAssist(user.id)).resolves.toBe(0);
  });

  it("covers replaced questions on every client after the say-it is answered", async () => {
    const { block, itemIds, screen, session } = await practiceWithSayIt();

    await answerSayItListening({
      blockId: block.id,
      input: {
        answer: { arrangedWords: ["rent"], kind: "listening" },
        attemptId: crypto.randomUUID(),
        durationMs: 1000,
        reason: "cantTalk",
        stepId: screen.stepId,
        timeZone: "UTC",
      },
      sessionId: session.id,
    });

    const read = await getStudyBlock({ blockId: block.id, sessionId: session.id });

    expect(read).toMatchObject({ detail: { block: { answered: 2 } }, status: "ready" });

    if (read.status !== "ready") {
      throw new Error("Missing block");
    }

    expect(
      read.detail.questions
        .filter((question) => question.answered)
        .map((question) => question.itemId),
    ).toStrictEqual(itemIds.slice(2));

    await expect(
      answerStudyQuestion({
        blockId: block.id,
        input: {
          answer: { selectedIndex: 0 },
          durationMs: 1000,
          itemId: itemIds[2]!,
          timeZone: "UTC",
        },
        sessionId: session.id,
      }),
    ).resolves.toMatchObject({ status: "alreadyAnswered" });
  });

  it("grades a recording once, credits the skill's review, and gives a second take the saved grade without a help check", async () => {
    const { block, screen, session, skill, user } = await practiceWithSayIt();
    vi.mocked(transcribeSpeech).mockResolvedValue(heard("How much is the rent?"));

    const input = {
      audio: AUDIO,
      fields: {
        attemptId: crypto.randomUUID(),
        blockId: block.id,
        durationMs: 2400,
        studySessionId: session.id,
        timeZone: "UTC",
      },
      stepId: screen.stepId,
    };

    const first = await gradeSpokenAnswer(input);

    expect(first).toMatchObject({ grade: { isCorrect: true }, status: "graded" });
    await expect(gradeSpokenAnswer(input)).resolves.toStrictEqual(first);

    await expect(
      gradeSpokenAnswer({ ...input, fields: { ...input.fields, attemptId: crypto.randomUUID() } }),
    ).resolves.toStrictEqual(first);

    expect(gradingTranscriptions()).toHaveLength(1);

    const [assist, attempts, credit, saved] = await Promise.all([
      countAssist(user.id),
      db.query.attempts.findMany({
        where: { stepId: screen.stepId, studySessionId: session.id, userId: user.id },
      }),
      db.query.learnerSkills.findFirst({ where: { skillId: skill.id, userId: user.id } }),
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ]);

    expect(assist).toBe(1);
    expect(attempts).toMatchObject([{ isCorrect: true, skillId: skill.id }]);
    expect(credit?.lastReviewedAt).not.toBeNull();
    expect(readBlockPayload(saved).sayIt?.attemptId).toBe(attempts[0]?.id);
  });

  it("admits only one paid take when two clients submit concurrently", async () => {
    const { block, screen, session, user } = await practiceWithSayIt();
    const started = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();

    vi.mocked(transcribeSpeech).mockImplementation(async () => {
      started.resolve(null);
      await release.promise;
      return heard("How much is the rent?");
    });

    const input = {
      audio: AUDIO,
      fields: {
        attemptId: crypto.randomUUID(),
        blockId: block.id,
        durationMs: 2400,
        studySessionId: session.id,
        timeZone: "UTC",
      },
      stepId: screen.stepId,
    };

    const first = gradeSpokenAnswer(input);
    await started.promise;

    try {
      await expect(
        gradeSpokenAnswer({
          ...input,
          fields: { ...input.fields, attemptId: crypto.randomUUID() },
        }),
      ).resolves.toMatchObject({ status: "slowDown" });

      await expect(countAssist(user.id)).resolves.toBe(1);
    } finally {
      release.resolve(null);
    }

    const saved = await first;

    expect(saved).toMatchObject({ status: "graded" });

    await expect(
      gradeSpokenAnswer({ ...input, fields: { ...input.fields, attemptId: crypto.randomUUID() } }),
    ).resolves.toStrictEqual(saved);

    expect(gradingTranscriptions()).toHaveLength(1);
    await expect(countAssist(user.id)).resolves.toBe(1);
  });

  it("records a charged take whose verdict loses to an answer on another client", async () => {
    const flush = runDeferredWork();
    const { block, itemIds, screen, session, user } = await practiceWithSayIt();
    const started = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();

    vi.mocked(transcribeSpeech).mockImplementation(async () => {
      started.resolve(null);
      await release.promise;
      return heard("How much is the rent?");
    });

    const input = {
      audio: AUDIO,
      fields: {
        attemptId: crypto.randomUUID(),
        blockId: block.id,
        durationMs: 2400,
        studySessionId: session.id,
        timeZone: "UTC",
      },
      stepId: screen.stepId,
    };

    const grading = gradeSpokenAnswer(input);
    await started.promise;

    try {
      await expect(
        answerStudyQuestion({
          blockId: block.id,
          input: {
            answer: { selectedIndex: 0 },
            durationMs: 1000,
            itemId: itemIds[2]!,
            timeZone: "UTC",
          },
          sessionId: session.id,
        }),
      ).resolves.toMatchObject({ status: "ready" });
    } finally {
      release.resolve(null);
    }

    await expect(grading).resolves.toMatchObject({ status: "notFound" });

    await flush();

    expect(trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Say It Answered",
        properties: expect.objectContaining({
          assessment_status: "superseded",
          charged: true,
          is_correct: null,
          session_id: session.id,
        }),
      }),
    );

    await expect(countAssist(user.id)).resolves.toBe(1);
  });

  it("records a charged silent take with its session even though it saves no answer", async () => {
    const flush = runDeferredWork();
    const { block, screen, session, user } = await practiceWithSayIt();
    vi.mocked(transcribeSpeech).mockResolvedValue(heard(""));

    const input = {
      audio: AUDIO,
      fields: {
        attemptId: crypto.randomUUID(),
        blockId: block.id,
        durationMs: 2400,
        studySessionId: session.id,
        timeZone: "UTC",
      },
      stepId: screen.stepId,
    };

    await expect(gradeSpokenAnswer(input)).resolves.toMatchObject({ status: "noSpeech" });

    await flush();

    expect(trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Say It Answered",
        properties: expect.objectContaining({
          assessment_status: "noSpeech",
          charged: true,
          is_correct: null,
          session_id: session.id,
        }),
      }),
    );

    await expect(countAssist(user.id)).resolves.toBe(1);

    await expect(
      db.$count(
        tables.attempts,
        matching.attempts({ stepId: screen.stepId, studySessionId: session.id }),
      ),
    ).resolves.toBe(0);
  });

  it("schedules a miss's pronunciation review once and keeps the clip off another take's saved verdict", async () => {
    const transcript = "How much is the rain?";

    vi.mocked(transcribeWithAzureSpeech).mockResolvedValueOnce({
      data: {
        text: transcript,
        words: transcript
          .split(" ")
          .map((word, index) => ({ endMs: (index + 1) * 200, startMs: index * 200, text: word })),
      },
    } as Awaited<ReturnType<typeof transcribeWithAzureSpeech>>);

    const { block, screen, session, user } = await practiceWithSayIt();
    vi.mocked(transcribeSpeech).mockResolvedValue(heard("How much is the rain?"));

    judgeHears({
      transcript: "How much is the rain?",
      words: "How much is the rent?"
        .split(" ")
        .map((text) => ({
          heard: text === "rent?" ? "rain" : null,
          issue: null,
          status: text === "rent?" ? ("different" as const) : ("correct" as const),
          text,
        })),
    });

    vi.mocked(explainSpokenAnswer).mockResolvedValue({
      data: { explanation: "Say rent." },
      provenance: heard("").provenance,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    const input = {
      audio: AUDIO,
      fields: {
        attemptId: crypto.randomUUID(),
        blockId: block.id,
        durationMs: 2400,
        studySessionId: session.id,
        timeZone: "UTC",
      },
      stepId: screen.stepId,
    };

    const result = await gradeSpokenAnswer(input);

    expect(result).toMatchObject({ grade: { isCorrect: false }, status: "graded" });

    const reviews = () =>
      db.query.pronunciationReviews.findMany({
        columns: {},
        where: { userId: user.id },
        with: { word: { columns: { word: true } } },
      });

    await expect(reviews()).resolves.toMatchObject([
      { word: { word: expect.stringMatching(/^rent/u) } },
    ]);

    expect(result).toMatchObject({
      grade: { disputeId: null, wordsToPractice: [{ takeClip: { endMs: 1000, startMs: 800 } }] },
    });

    const retry = await gradeSpokenAnswer({
      ...input,
      fields: { ...input.fields, attemptId: crypto.randomUUID() },
    });

    expect(retry).toMatchObject({
      grade: { isCorrect: false, wordsToPractice: [{ heard: "rain" }] },
    });

    expect(retry.status === "graded" && retry.grade.wordsToPractice[0]).not.toHaveProperty(
      "takeClip",
    );

    await expect(reviews()).resolves.toHaveLength(1);
  });

  it("refuses another learner's block, another screen and a block not started before any help check", async () => {
    const { block, screen, session, user } = await practiceWithSayIt();
    const foreign = await userFixture();

    const input = {
      audio: AUDIO,
      fields: {
        attemptId: crypto.randomUUID(),
        blockId: block.id,
        durationMs: 2400,
        studySessionId: session.id,
        timeZone: "UTC",
      },
      stepId: crypto.randomUUID(),
    };

    await expect(gradeSpokenAnswer(input)).resolves.toStrictEqual({ status: "notFound" });

    await db
      .update(tables.studySessionBlocks)
      .set({ status: "skipped" })
      .where(eq(tables.studySessionBlocks.id, block.id));

    await expect(gradeSpokenAnswer({ ...input, stepId: screen.stepId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await db
      .update(tables.studySessionBlocks)
      .set({ status: "active" })
      .where(eq(tables.studySessionBlocks.id, block.id));

    mockSession(foreign.id);

    await expect(gradeSpokenAnswer({ ...input, stepId: screen.stepId })).resolves.toStrictEqual({
      status: "notFound",
    });

    expect(transcribeSpeech).not.toHaveBeenCalled();
    await expect(countAssist(user.id)).resolves.toBe(0);
  });

  it("checks its listening screen without a help check, saves a miss and takes no second answer", async () => {
    const { block, screen, session, user } = await practiceWithSayIt();

    const input = {
      answer: { arrangedWords: ["rent", "the", "is"], kind: "listening" as const },
      attemptId: crypto.randomUUID(),
      durationMs: 9000,
      reason: "cantTalk" as const,
      stepId: screen.stepId,
      timeZone: "UTC",
    };

    await expect(
      answerSayItListening({ blockId: block.id, input, sessionId: session.id }),
    ).resolves.toMatchObject({ result: { isCorrect: false, savedMistake: true }, status: "ready" });

    await expect(
      answerSayItListening({
        blockId: block.id,
        input: { ...input, attemptId: crypto.randomUUID() },
        sessionId: session.id,
      }),
    ).resolves.toStrictEqual({ status: "alreadyAnswered" });

    await expect(
      gradeSpokenAnswer({
        audio: AUDIO,
        fields: {
          attemptId: crypto.randomUUID(),
          blockId: block.id,
          durationMs: 2400,
          studySessionId: session.id,
          timeZone: "UTC",
        },
        stepId: screen.stepId,
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    const [assist, mistakes] = await Promise.all([
      countAssist(user.id),
      db.$count(tables.mistakes, matching.mistakes({ stepId: screen.stepId, userId: user.id })),
    ]);

    expect(assist).toBe(0);
    expect(mistakes).toBe(1);
    expect(transcribeSpeech).not.toHaveBeenCalled();
  });
});
