import { assessPronunciation } from "@zoonk/ai/tasks/language/assess-pronunciation";
import { explainSpokenAnswer } from "@zoonk/ai/tasks/language/explain-spoken-answer";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { assert, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { judgeHears } from "../_test-utils/pronunciation-judge";
import { mistakeShowing, pickInMistake } from "../_test-utils/shown-choice";
import { gradingTranscriptions } from "../_test-utils/transcriptions";
import { getAllowance } from "../entitlements/get-allowance";
import { getUsageRule } from "../entitlements/limits";
import { readSkillMistakeSignals } from "../learner/read-skill-mistake-signals";
import { gradeSpokenAnswer } from "../library/language/grade-spoken-answer";
import { matchSpokenAnswer } from "../library/language/spoken-answer-match";
import { moveOnFromHeldTakes } from "../spoken-takes/_test-utils/move-on";
import { toSnapshotInput } from "./_utils/answer-notebook";
import { answerMistakePractice } from "./answer-mistake-practice";
import { finishMistakePractice } from "./finish-mistake-practice";
import { getMistakePractice } from "./get-mistake-practice";
import { loadMistakeReplay } from "./mistake-replay";

const AUDIO = { bytes: ONE_SECOND_RECORDING, mediaType: "audio/webm" };
const TARGET_TEXT = "How much is the rent?";

async function setup() {
  const [user, lesson, skill] = await Promise.all([
    userFixture(),
    libraryLessonFixture({ language: "pt", targetLanguage: "en" }),
    skillFixture(),
  ]);

  const step = await libraryStepFixture({
    content: {
      language: "en",
      prompt: "Ask about the rent.",
      targetText: TARGET_TEXT,
      translation: "Quanto é o aluguel?",
    },
    kind: "spokenAnswer",
    lessonId: lesson.id,
    skillId: skill.id,
  });

  const mistake = await mistakeFixture({
    createdAt: new Date(Date.now() - 86_400_000),
    skillId: skill.id,
    snapshot: {
      answer: "How much rent?",
      correctAnswer: TARGET_TEXT,
      question: `Ask about the rent.\n\n${TARGET_TEXT}`,
    },
    stepId: step.id,
    userId: user.id,
  });

  mockSession(user.id);
  const replay = await loadMistakeReplay({ mistake, userId: user.id });

  expect(replay).not.toBeNull();

  await db
    .update(tables.mistakes)
    .set({
      snapshot: toSnapshotInput({
        answer: "How much rent?",
        correctAnswer: TARGET_TEXT,
        question: `Ask about the rent.\n\n${TARGET_TEXT}`,
        replay,
      }),
    })
    .where(eq(tables.mistakes.id, mistake.id));

  return { mistake, step, user };
}

function targetTranscript(text = TARGET_TEXT) {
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

async function assistsUsed() {
  const allowance = await getAllowance();
  return allowance?.items.find((item) => item.kind === "assist")?.usedToday;
}

function hearTarget() {
  vi.mocked(transcribeSpeech).mockResolvedValue(targetTranscript());
}

describe("Original notebook questions", () => {
  it("grades the saved spoken question after deletion and replays its recording without another model call", async () => {
    const { mistake, step, user } = await setup();
    await db.delete(tables.steps).where(eq(tables.steps.id, step.id));
    hearTarget();

    const input = {
      audio: AUDIO,
      fields: {
        attemptId: crypto.randomUUID(),
        durationMs: 2400,
        mistakeId: mistake.id,
        timeZone: "UTC",
      },
      stepId: step.id,
    };

    const first = await gradeSpokenAnswer(input);
    const second = await gradeSpokenAnswer(input);

    expect(first).toMatchObject({
      grade: {
        isCorrect: true,
        practice: { fixed: true, fixedMistakeIds: [mistake.id], mistakeStatus: "fixed" },
        transcript: TARGET_TEXT,
      },
      status: "graded",
    });

    expect(second).toMatchObject(first);
    expect(gradingTranscriptions()).toHaveLength(1);
    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(1);
  });

  it("rejects another learner's mistake and a different question before spending", async () => {
    const { mistake, step } = await setup();
    const foreign = await userFixture();

    const input = {
      audio: AUDIO,
      fields: { attemptId: crypto.randomUUID(), durationMs: 2400, mistakeId: mistake.id },
      stepId: crypto.randomUUID(),
    };

    await expect(gradeSpokenAnswer(input)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(foreign.id);

    await expect(gradeSpokenAnswer({ ...input, stepId: step.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    expect(transcribeSpeech).not.toHaveBeenCalled();
  });

  it("replays a missed start without recording a practice answer or generating an explanation", async () => {
    const { mistake, step, user } = await setup();
    const transcript = "Much is the rent?";

    const { words } = matchSpokenAnswer({
      expected: TARGET_TEXT,
      heard: transcript,
      language: "en",
    });

    const heard = { ...targetTranscript(), data: { text: transcript } };
    vi.mocked(transcribeSpeech).mockResolvedValueOnce(heard).mockResolvedValueOnce(heard);

    judgeHears({ transcript, words: words.map((word) => ({ ...word, issue: null })) });

    const input = {
      audio: AUDIO,
      fields: { attemptId: crypto.randomUUID(), durationMs: 2400, mistakeId: mistake.id },
      stepId: step.id,
    };

    await expect(
      gradeSpokenAnswer({ ...input, fields: { ...input.fields, micStartupMs: 400 } }),
    ).resolves.toStrictEqual({ status: "missedStart" });

    await expect(gradeSpokenAnswer(input)).resolves.toStrictEqual({ status: "missedStart" });

    expect(gradingTranscriptions()).toHaveLength(1);
    expect(explainSpokenAnswer).not.toHaveBeenCalled();

    await Promise.all([
      expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(0),
      expect(
        db.query.mistakes.findFirst({ columns: { status: true }, where: { id: mistake.id } }),
      ).resolves.toStrictEqual({ status: mistake.status }),
      expect(
        db.$count(tables.pronunciationReviews, eq(tables.pronunciationReviews.userId, user.id)),
      ).resolves.toBe(0),
      expect(
        db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
      ).resolves.toBe(1),
    ]);
  });

  it("counts a right answer to a mistake made against the clock however long it took", async () => {
    const { mistake, step, user } = await setup();

    await db
      .update(tables.mistakes)
      .set({ cause: "time" })
      .where(eq(tables.mistakes.id, mistake.id));

    hearTarget();

    const result = await gradeSpokenAnswer({
      audio: AUDIO,
      fields: {
        attemptId: crypto.randomUUID(),
        durationMs: 2400,
        mistakeId: mistake.id,
        practiceDurationMs: 50_000,
        timeZone: "UTC",
      },
      stepId: step.id,
    });

    expect(result).toMatchObject({
      grade: { isCorrect: true, practice: { isCorrect: true } },
      status: "graded",
    });

    await expect(
      db.query.attempts.findFirst({ where: { userId: user.id } }),
    ).resolves.toMatchObject({ durationMs: 50_000, isCorrect: true });
  });

  it("admits concurrent recording retries once and allows the saved result to be read again", async () => {
    const { mistake, step, user } = await setup();
    const started = Promise.withResolvers<boolean>();
    const finish = Promise.withResolvers<boolean>();

    vi.mocked(transcribeSpeech).mockImplementationOnce(async () => {
      started.resolve(true);
      await finish.promise;
      return targetTranscript();
    });

    const input = {
      audio: AUDIO,
      fields: {
        attemptId: crypto.randomUUID(),
        durationMs: 2400,
        mistakeId: mistake.id,
        timeZone: "UTC",
      },
      stepId: step.id,
    };

    const first = gradeSpokenAnswer(input);
    await started.promise;

    try {
      await expect(gradeSpokenAnswer(input)).resolves.toStrictEqual({
        retryAfterSeconds: 1,
        status: "slowDown",
      });
    } finally {
      finish.resolve(true);
    }

    const recorded = await first;

    expect(recorded.status).toBe("graded");
    await expect(gradeSpokenAnswer(input)).resolves.toMatchObject(recorded);
    expect(gradingTranscriptions()).toHaveLength(1);
    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(1);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
    ).resolves.toBe(1);
  });

  it("grades a retried recording in a day block once and a new recording that day without a second credit", async () => {
    const { mistake, step, user } = await setup();
    const userId = user.id;
    const heard = "How much rent?";
    vi.mocked(transcribeSpeech).mockResolvedValue(targetTranscript(heard));

    vi.mocked(explainSpokenAnswer).mockResolvedValue({
      data: { explanation: "Ask the whole question." },
      provenance: targetTranscript().provenance,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    vi.mocked(assessPronunciation).mockImplementation(async ({ expectedText, language }) => {
      const { words } = matchSpokenAnswer({ expected: expectedText, heard, language });

      return {
        data: { transcript: heard, words: words.map((word) => ({ ...word, issue: null })) },
      } as Awaited<ReturnType<typeof assessPronunciation>>;
    });

    const session = await studySessionFixture({ userId });

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { mistakeIds: [mistake.id] },
      sessionId: session.id,
      status: "active",
    });

    const roundId = crypto.randomUUID();

    const record = (attemptId: string) =>
      gradeSpokenAnswer({
        audio: AUDIO,
        fields: {
          attemptId,
          blockId: block.id,
          durationMs: 2400,
          mistakeId: mistake.id,
          roundId,
          timeZone: "UTC",
        },
        stepId: step.id,
      });

    const recording = crypto.randomUUID();
    const first = await record(recording);

    expect(first).toMatchObject({
      grade: { isCorrect: false, practice: { requiresLaterDay: false } },
      status: "graded",
    });

    await expect(record(recording)).resolves.toStrictEqual(first);
    expect(gradingTranscriptions()).toHaveLength(1);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId })),
    ).resolves.toBe(1);

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, userId))).resolves.toBe(0);

    const heldId = first.status === "graded" ? first.grade.disputeId : null;
    assert(heldId);

    await expect(
      getMistakePractice({ blockId: block.id, includeAllFormats: true, timeZone: "UTC" }),
    ).resolves.toMatchObject({
      practice: [],
      progress: [{ answerId: heldId, disputed: false, verdict: "wrong" }],
      roundId,
    });

    await expect(
      finishMistakePractice({ answerIds: [heldId], blockId: block.id, roundId, timeZone: "UTC" }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, userId))).resolves.toBe(1);

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(
      gradeSpokenAnswer({
        audio: AUDIO,
        fields: {
          attemptId: crypto.randomUUID(),
          blockId: block.id,
          durationMs: 2400,
          mistakeId: mistake.id,
          timeZone: "UTC",
        },
        stepId: step.id,
      }),
    ).resolves.toMatchObject({ grade: { isCorrect: false }, status: "graded" });

    expect(gradingTranscriptions()).toHaveLength(2);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId })),
    ).resolves.toBe(2);

    await moveOnFromHeldTakes(userId);

    const [attempts, skillStates] = await Promise.all([
      db.query.attempts.findMany({ orderBy: { answeredAt: "asc" }, where: { userId } }),
      db.query.learnerSkills.findMany({ where: { skillId: mistake.skillId!, userId } }),
    ]);

    expect(attempts).toMatchObject([
      { evidence: "replay", isCorrect: false },
      { evidence: null, isCorrect: false },
    ]);

    expect(skillStates).toMatchObject([{ reps: 1 }]);

    const signals = await readSkillMistakeSignals({
      now: new Date(),
      skillIds: [mistake.skillId!],
      userId,
    });

    expect(signals.get(mistake.skillId!)).toMatchObject({
      latestMiss: { id: attempts[0]?.id },
      stuck: false,
    });
  });

  it("keeps other block questions available at the spoken limit and completes after they are answered", async () => {
    const { mistake, step, user } = await setup();
    const userId = user.id;

    const [session, item] = await Promise.all([
      studySessionFixture({ userId }),
      itemFixture({ content: choiceItemContent(), skillId: mistake.skillId! }),
    ]);

    const choice = await mistakeFixture({ itemId: item.id, skillId: mistake.skillId, userId });

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { mistakeIds: [mistake.id, choice.id] },
      sessionId: session.id,
      status: "active",
    });

    const count = getUsageRule({ kind: "assist", tier: "free" }).day ?? 0;

    await db
      .insert(tables.usageRecords)
      .values(
        Array.from({ length: count }, () => ({
          kind: "assist" as const,
          targetId: crypto.randomUUID(),
          userId,
        })),
      );

    await expect(
      gradeSpokenAnswer({
        audio: AUDIO,
        fields: {
          attemptId: crypto.randomUUID(),
          blockId: block.id,
          durationMs: 2400,
          mistakeId: mistake.id,
          timeZone: "UTC",
        },
        stepId: step.id,
      }),
    ).resolves.toMatchObject({ status: "limitReached" });

    expect(transcribeSpeech).not.toHaveBeenCalled();

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "active" });

    const practice = await getMistakePractice({ blockId: block.id });

    expect(
      practice.status === "ready" && practice.practice.map((entry) => entry.mistakeId),
    ).toContain(choice.id);

    await expect(
      answerMistakePractice({
        input: {
          answer: await pickInMistake({ mistakeId: choice.id }),
          durationMs: 2000,
          itemId: item.id,
          run: { answerIds: [], blockId: block.id },
          showing: await mistakeShowing(choice.id),
          timeZone: "UTC",
        },
        mistakeId: choice.id,
      }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "open" });
  });

  it("returns a failed recording’s help and admits the retry before hearing it again", async () => {
    const { mistake, step, user } = await setup();

    vi.mocked(transcribeSpeech)
      .mockRejectedValueOnce(new Error("Speech provider unavailable"))
      .mockResolvedValueOnce(targetTranscript())
      .mockResolvedValueOnce(targetTranscript());

    const outage = new Error("Speech provider unavailable");
    vi.mocked(assessPronunciation).mockRejectedValueOnce(outage).mockRejectedValueOnce(outage);

    const input = {
      audio: AUDIO,
      fields: {
        attemptId: crypto.randomUUID(),
        durationMs: 2400,
        mistakeId: mistake.id,
        timeZone: "UTC",
      },
      stepId: step.id,
    };

    await expect(gradeSpokenAnswer(input)).rejects.toThrow("Speech provider unavailable");

    await expect(assistsUsed()).resolves.toBe(0);

    await expect(gradeSpokenAnswer(input)).resolves.toMatchObject({
      grade: { practice: { fixed: true } },
      status: "graded",
    });

    await expect(assistsUsed()).resolves.toBe(1);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
    ).resolves.toBe(2);

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(1);
  });
});
