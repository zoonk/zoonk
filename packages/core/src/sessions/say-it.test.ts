import { explainSpokenAnswer } from "@zoonk/ai/tasks/language/explain-spoken-answer";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture, learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { listOwed } from "../_test-utils/follow-ups";
import { mockSession } from "../_test-utils/mock-session";
import { judgeHears } from "../_test-utils/pronunciation-judge";
import { gradingTranscriptions } from "../_test-utils/transcriptions";
import { trackServerEvent } from "../analytics/server";
import { followUpSchema } from "../follow-ups/follow-up-contract";
import { schedulePronunciationReviews } from "../language/pronunciation/schedule-pronunciation-reviews";
import { gradeSpokenAnswer } from "../library/language/grade-spoken-answer";
import { loadSayItWork } from "./_utils/load-say-it";
import { placeSayIts } from "./_utils/say-it-blocks";
import { keepSayItsWithinDay } from "./_utils/say-it-day-limit";
import { answerStudyQuestion } from "./answer-study-question";
import { readBlockPayload, toBlockPayload } from "./block-payload";
import { getStudyBlock } from "./get-study-block";
import { answerSayItListening } from "./say-it-listening";

const AUDIO = { bytes: ONE_SECOND_RECORDING, mediaType: "audio/webm" };
const DAY_MS = 86_400_000;
const NO_SKIPS = { skippedActivities: [] };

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

  await prisma.step.update({ data: { skillId }, where: { id: step.id } });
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

function loadWork({
  goal,
  settings = NO_SKIPS,
  skillId,
}: {
  goal: Awaited<ReturnType<typeof goalFixture>>;
  settings?: { skippedActivities: ("speaking" | "listening" | "vocabulary" | "writing")[] };
  skillId: string;
}) {
  return loadSayItWork({
    goal,
    localDate: new Date(new Date().toISOString().slice(0, 10)),
    now: new Date(),
    settings,
    skillIds: [skillId],
    until: new Date(Date.now() + DAY_MS),
    userId: goal.userId,
  });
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

  const work = await loadWork({ goal, skillId: skill.id });
  const itemIds = items.map((item) => item.id);

  const [placed] = placeSayIts({
    blocks: [
      {
        canDo: null,
        estimatedMinutes: 6,
        kind: "practice",
        lessonId: null,
        payload: toBlockPayload({ itemIds, skillIds: [skill.id] }),
      },
    ],
    practice: itemIds.map((itemId) => ({ itemId, skillId: skill.id })),
    work,
  });

  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

  const block = await studySessionBlockFixture({
    estimatedMinutes: placed?.estimatedMinutes,
    kind: "practice",
    payload: placed?.payload,
    sessionId: session.id,
    startedAt: new Date(),
    status: "active",
  });

  mockSession(user.id);
  return { block, goal, itemIds, screen, session, skill, user };
}

function countAssist(userId: string) {
  return prisma.usageRecord.count({ where: { kind: "assist", userId } });
}

describe("choosing a say-it", () => {
  it("offers none to a balanced goal, or when the plan skips speaking", async () => {
    const [balanced, conversation] = await Promise.all([learner({ focus: "balanced" }), learner()]);

    await Promise.all(
      [balanced, conversation].map(async ({ skill, user }) => {
        const { stepId } = await spokenScreen({ sentenceText: "Where is it?", skillId: skill.id });
        await attemptFixture({ isCorrect: false, skillId: skill.id, stepId, userId: user.id });
      }),
    );

    await expect(loadWork({ ...balanced, skillId: balanced.skill.id })).resolves.toBeUndefined();

    await expect(
      loadWork({
        ...conversation,
        settings: { skippedActivities: ["speaking"] },
        skillId: conversation.skill.id,
      }),
    ).resolves.toBeUndefined();

    await expect(
      loadWork({ ...conversation, skillId: conversation.skill.id }),
    ).resolves.toMatchObject({ candidates: [{ source: "missed" }], practice: true, review: true });
  });

  it("offers a missed sentence first, then one on a skill due today, and leaves out one practiced in pronunciation", async () => {
    const { goal, skill, user } = await learner();

    const [due, missed, practiced, notDue] = await Promise.all([
      spokenScreen({ sentenceText: "I would like a coffee.", skillId: skill.id }),
      spokenScreen({ sentenceText: "Where is the station?", skillId: skill.id }),
      spokenScreen({ sentenceText: "The bill, please.", skillId: skill.id }),
      skillFixture().then((other) =>
        spokenScreen({ sentenceText: "See you soon.", skillId: other.id }),
      ),
    ]);

    const word = await prisma.word.create({
      data: {
        organizationId: practiced.sentence.organizationId,
        targetLanguage: "en",
        word: "bill",
      },
    });

    await Promise.all([
      learnerSkillFixture({
        due: new Date(Date.now() - DAY_MS),
        skillId: skill.id,
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: new Date(Date.now() - 3 * DAY_MS),
        stepId: due.stepId,
        userId: user.id,
      }),
      attemptFixture({ isCorrect: false, stepId: missed.stepId, userId: user.id }),
      attemptFixture({ isCorrect: false, stepId: practiced.stepId, userId: user.id }),
      attemptFixture({ stepId: notDue.stepId, userId: user.id }),
      pronunciationReviewFixture({
        dueAt: new Date(Date.now() - 1000),
        sentenceId: practiced.sentence.id,
        userId: user.id,
        wordId: word.id,
      }),
    ]);

    const work = await loadWork({ goal, skillId: skill.id });

    expect(
      work?.candidates.map(({ lesson, source }) => ({ source, stepId: lesson.step.id })),
    ).toStrictEqual([
      { source: "missed", stepId: missed.stepId },
      { source: "due", stepId: due.stepId },
    ]);
  });

  it("keeps the study day to one say-it in practice and one in review, across its sessions", async () => {
    const { block, goal, skill, user } = await practiceWithSayIt();

    await expect(loadWork({ goal, skillId: skill.id })).resolves.toBeUndefined();

    await prisma.studySessionBlock.update({ data: { kind: "review" }, where: { id: block.id } });

    const [{ stepId }, other] = await Promise.all([
      spokenScreen({ sentenceText: "Is this seat free?", skillId: skill.id }),
      goalFixture({ kind: "language", targetLanguage: "en", userId: user.id }),
    ]);

    await attemptFixture({ isCorrect: false, stepId, userId: user.id });

    await expect(loadWork({ goal, skillId: skill.id })).resolves.toMatchObject({
      practice: true,
      review: false,
    });

    await expect(
      loadWork({
        goal: { ...other, details: { languageFocus: "conversation" } },
        skillId: skill.id,
      }),
    ).resolves.toMatchObject({ practice: true, review: false });
  });

  it("drops a say-it another goal's day already saved, when both days were built before either saved", async () => {
    const { block, session, user } = await practiceWithSayIt();
    const payload = readBlockPayload(block);
    const planned = { estimatedMinutes: 6, payload };

    const kept = await prisma.$transaction((tx) =>
      keepSayItsWithinDay({
        blocks: [
          { ...planned, kind: "practice" as const },
          { ...planned, kind: "review" as const },
        ],
        localDate: session.localDate,
        tx,
        userId: user.id,
      }),
    );

    expect(kept.map((entry) => [entry.kind, Boolean(entry.payload.sayIt)])).toStrictEqual([
      ["practice", false],
      ["review", true],
    ]);

    expect(kept[0]?.payload.itemIds).toStrictEqual(payload.itemIds);
  });
});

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
          lesson: { step: { id: screen.stepId } },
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
      prisma.attempt.findMany({
        where: { stepId: screen.stepId, studySessionId: session.id, userId: user.id },
      }),
      prisma.learnerSkill.findUnique({
        where: { userSkill: { skillId: skill.id, userId: user.id } },
      }),
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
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
      prisma.attempt.count({ where: { stepId: screen.stepId, studySessionId: session.id } }),
    ).resolves.toBe(0);
  });

  it("owes a miss's pronunciation work with the answer and keeps it across replay", async () => {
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

    const allOwed = await listOwed(user.id);
    const owed = allOwed.filter((followUp) => followUp.kind === "schedulePronunciationReviews");

    expect(owed).toMatchObject([
      { input: { missedIn: "How much is the rent?", words: [expect.stringMatching(/^rent/u)] } },
    ]);

    await expect(prisma.pronunciationReview.count({ where: { userId: user.id } })).resolves.toBe(0);
    await expect(gradeSpokenAnswer(input)).resolves.toStrictEqual(result);

    const afterReplay = await listOwed(user.id);

    expect(
      afterReplay.filter((followUp) => followUp.kind === "schedulePronunciationReviews"),
    ).toStrictEqual(owed);

    const work = followUpSchema.parse(owed[0]);

    if (work?.kind !== "schedulePronunciationReviews") {
      throw new Error("No pronunciation follow-up");
    }

    await schedulePronunciationReviews({ ...work.input, userId: user.id });

    await expect(prisma.pronunciationReview.count({ where: { userId: user.id } })).resolves.toBe(1);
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

    await prisma.studySessionBlock.update({ data: { status: "pending" }, where: { id: block.id } });

    await expect(gradeSpokenAnswer({ ...input, stepId: screen.stepId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await prisma.studySessionBlock.update({ data: { status: "active" }, where: { id: block.id } });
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
      prisma.mistake.count({ where: { stepId: screen.stepId, userId: user.id } }),
    ]);

    expect(assist).toBe(0);
    expect(mistakes).toBe(1);
    expect(transcribeSpeech).not.toHaveBeenCalled();
  });
});
