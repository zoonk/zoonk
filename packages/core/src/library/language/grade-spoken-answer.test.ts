import { readFileSync } from "node:fs";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { assessPronunciation } from "@zoonk/ai/tasks/language/assess-pronunciation";
import { transcribeWithAzureSpeech } from "@zoonk/ai/tasks/language/azure-speech-transcript";
import { explainSpokenAnswer } from "@zoonk/ai/tasks/language/explain-spoken-answer";
import {
  NO_SPEECH_CHECK_MODEL,
  transcribeSpeech,
} from "@zoonk/ai/tasks/language/transcribe-speech";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { aiOrganizationFixture, organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { sentenceFixture } from "@zoonk/testing/fixtures/words";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { listOwed } from "../../_test-utils/follow-ups";
import { GUEST_OUT_OF_HELP, useGuestOutOfHelp } from "../../_test-utils/guest-out-of-help";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { expectJudgedWith, judgeHears } from "../../_test-utils/pronunciation-judge";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { gradingTranscriptions } from "../../_test-utils/transcriptions";
import { trackServerEvent } from "../../analytics/server";
import { appliedFixFixture } from "../../content-fixes/_test-utils/applied-fix";
import { toJson } from "../../content-fixes/_utils/resolved-change";
import * as languageEvidence from "../../language/levels/record-language-evidence";
import { lessonRunFixture } from "../../lesson-player/_test-utils/lesson-run-fixture";
import { typedGrade } from "../../lesson-player/_test-utils/typed-grade";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { moveOnFromHeldTakes } from "../../spoken-takes/_test-utils/move-on";
import { gradeSpokenAnswer } from "./grade-spoken-answer";
import { matchSpokenAnswer } from "./spoken-answer-match";

vi.mock("@zoonk/ai/tasks/language/azure-speech-transcript", () => ({
  transcribeWithAzureSpeech: vi.fn(async () => null),
}));

const { started } = vi.hoisted(() => ({ started: [] as unknown[] }));

vi.mock("@vercel/functions", () => ({ waitUntil: (work: unknown) => started.push(work) }));

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/u;

function sentTips() {
  return vi
    .mocked(trackServerEvent)
    .mock.calls.flatMap(([event]) => (event.name === "Pronunciation Tip Shown" ? [event] : []));
}

const TARGET_TEXT = "How much is the rent?";
const AUDIO = { bytes: ONE_SECOND_RECORDING, mediaType: "audio/webm;codecs=opus" };

/** 61 seconds of Opus at 6 kbps: 18 KB, far under the size limit. */
const OVER_A_MINUTE = new Uint8Array(
  readFileSync(new URL("_test-utils/over-a-minute.webm", import.meta.url)),
);

/** The same audio with its WebM `TimestampScale` cut 1,000-fold: its timestamps claim 61 ms. */
function withShrunkTimestamps(recording: Uint8Array): Uint8Array {
  const scale = Buffer.from("2ad7b1830f4240", "hex");
  const at = Buffer.from(recording).indexOf(scale);
  const forged = new Uint8Array(recording);
  forged.set(Buffer.from("0003e8", "hex"), at + scale.length - 3);
  return forged;
}

const FIELDS = { durationMs: 2400, timeZone: "America/Sao_Paulo" };

/** Unless a test says otherwise, the recording judge hears what the transcript says, after the tips. */
function judgeAgreesWithTranscript() {
  vi.mocked(assessPronunciation).mockImplementation(
    async ({ expectedText, language, transcriberHeard }) => {
      await Promise.all(started);
      const heard = transcriberHeard ?? "";
      const { words } = matchSpokenAnswer({ expected: expectedText, heard, language });

      return {
        data: { transcript: heard, words: words.map((word) => ({ ...word, issue: null })) },
      } as Awaited<ReturnType<typeof assessPronunciation>>;
    },
  );
}

const queuedTranscripts: string[] = [];

/** What the second transcriber hears, when it isn't what the default one does. */
let secondHears: string | null;

function mockTranscript(text: string) {
  queuedTranscripts.push(text);
}

/** The default transcriber writes the queued transcripts in order, and the second hears the same. */
function transcribeQueued() {
  queuedTranscripts.length = 0;
  secondHears = null;
  let heard: string | undefined;

  vi.mocked(transcribeSpeech).mockImplementation(async ({ model }) => {
    heard = model === NO_SPEECH_CHECK_MODEL ? heard : queuedTranscripts.shift();
    const text = model === NO_SPEECH_CHECK_MODEL ? (secondHears ?? heard) : heard;

    if (text === undefined) {
      throw new Error("No transcript queued");
    }

    return taskResult({ text }, { model: model ?? "openai/gpt-transcribe" });
  });
}

function mockExplanation(explanation: string) {
  vi.mocked(explainSpokenAnswer).mockResolvedValueOnce(taskResult({ explanation }));
}

async function createSpokenStep(lesson: Parameters<typeof libraryLessonFixture>[0] = {}) {
  const [createdLesson, skill, organization] = await Promise.all([
    libraryLessonFixture({ language: "pt", targetLanguage: "en", ...lesson }),
    skillFixture(),
    aiOrganizationFixture(),
  ]);

  const sentence = await sentenceFixture({
    organizationId: organization.id,
    sentence: TARGET_TEXT,
  });

  return libraryStepFixture({
    content: {
      language: "en",
      prompt: "Pergunte quanto é o aluguel.",
      targetText: TARGET_TEXT,
      translation: "Quanto é o aluguel?",
    },
    kind: "spokenAnswer",
    lessonId: createdLesson.id,
    sentenceId: sentence.id,
    skillId: skill.id,
  });
}

describe(gradeSpokenAnswer, () => {
  beforeEach(() => {
    judgeAgreesWithTranscript();
    transcribeQueued();

    vi.mocked(generateLanguageAudio).mockResolvedValue({
      data: null,
      error: new Error("Text-to-speech is unavailable"),
    });
  });

  it("grades and charges a recording once across overlapping requests and a lost reply", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);
    mockTranscript(TARGET_TEXT);
    const fields = { ...FIELDS, attemptId: crypto.randomUUID() };
    const send = () => gradeSpokenAnswer({ audio: AUDIO, fields, stepId: step.id });

    const pair = await Promise.all([send(), send()]);
    const first = pair.find((result) => result.status === "graded");

    expect(first).toMatchObject({ grade: { isCorrect: true }, status: "graded" });

    expect(pair).toStrictEqual(
      pair.map((result) =>
        result.status === "slowDown" ? { retryAfterSeconds: 1, status: "slowDown" } : first,
      ),
    );

    await expect(send()).resolves.toStrictEqual(first);
    expect(gradingTranscriptions()).toHaveLength(1);

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId: step.id, userId: user.id })),
    ).resolves.toBe(1);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
    ).resolves.toBe(1);
  });

  it("keeps the paid grade when recording progress fails", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);
    mockTranscript(TARGET_TEXT);
    const fields = { ...FIELDS, attemptId: crypto.randomUUID() };
    const send = () => gradeSpokenAnswer({ audio: AUDIO, fields, stepId: step.id });

    // Fail after transcription and before the progress transaction.
    using failure = vi
      .spyOn(languageEvidence, "loadSpokenAnswerEvidence")
      .mockRejectedValueOnce(new Error("unavailable"));

    await expect(send()).rejects.toThrow("unavailable");

    await expect(send()).resolves.toMatchObject({
      grade: { transcript: TARGET_TEXT },
      status: "graded",
    });

    expect(failure).toHaveBeenCalledTimes(2);
    expect(gradingTranscriptions()).toHaveLength(1);
  });

  it("requires a signed-in learner", async () => {
    mockSession(null);

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: crypto.randomUUID() }),
    ).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it("grades the recording with the pinyin stored on the lesson step", async () => {
    const [step, user] = await Promise.all([
      createSpokenStep({ targetLanguage: "zh" }),
      userFixture(),
    ]);

    await db
      .update(tables.steps)
      .set({
        content: {
          language: "zh",
          prompt: "Say the name.",
          romanization: "Wǒ jiào Lín Fāng",
          targetText: "我叫林芳",
        },
      })
      .where(eq(tables.steps.id, step.id));

    mockSession(user.id);
    mockTranscript("我叫林方。");

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(result).toMatchObject({
      grade: { isCorrect: true, score: 1, transcript: "我叫林方。", wordsToPractice: [] },
      status: "graded",
    });

    expect(assessPronunciation).not.toHaveBeenCalled();
    await expect(db.$count(tables.mistakes, eq(tables.mistakes.userId, user.id))).resolves.toBe(0);
  });

  it("rejects audio it can't grade before calling any model", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);

    const results = await Promise.allSettled(
      [
        { bytes: new Uint8Array(), mediaType: "audio/webm" },
        { bytes: new Uint8Array([1]), mediaType: "video/mp4" },
        { bytes: new Uint8Array(2_000_001), mediaType: "audio/webm" },
        { bytes: new Uint8Array([1, 2, 3]), mediaType: "audio/webm" },
        { bytes: OVER_A_MINUTE, mediaType: "audio/webm" },
        { bytes: withShrunkTimestamps(OVER_A_MINUTE), mediaType: "audio/webm" },
        { bytes: AUDIO.bytes, mediaType: "audio/mpeg" },
      ].map((audio) => gradeSpokenAnswer({ audio, fields: FIELDS, stepId: step.id })),
    );

    expect(transcribeSpeech).not.toHaveBeenCalled();
    expect(assessPronunciation).not.toHaveBeenCalled();

    expect(results).toStrictEqual(
      Array.from({ length: 7 }, () => ({ status: "fulfilled", value: { status: "invalidAudio" } })),
    );
  });

  it("hides another learner's private lesson and steps that aren't spoken", async () => {
    const [owner, learner] = await Promise.all([userFixture(), userFixture()]);
    const privateStep = await createSpokenStep({ ownerId: owner.id, visibility: "private" });
    const lesson = await libraryLessonFixture();
    const explanationStep = await libraryStepFixture({ lessonId: lesson.id });

    mockSession(learner.id);

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: privateStep.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: explanationStep.id }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("doesn't score or save a take on a sentence fixed during the learner's open run, however old", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);

    await lessonRunFixture({
      lessonId: step.lessonId,
      startedAt: new Date(Date.now() - 2 * 3_600_000),
      userId: user.id,
    });

    const fixed = {
      language: "en",
      prompt: "Pergunte quanto é o aluguel.",
      targetText: "How much is the monthly rent?",
      translation: "Quanto é o aluguel?",
    };

    await db.update(tables.steps).set({ content: fixed }).where(eq(tables.steps.id, step.id));

    await appliedFixFixture({
      changes: [
        {
          fields: [{ after: fixed, before: toJson(step.content), field: "content" }],
          id: step.id,
          model: "Step",
          op: "set",
        },
      ],
      unitId: step.lessonId,
    });

    mockTranscript("How much is the rent");
    mockExplanation('Ouvimos "rent".');

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(result).toMatchObject({
      grade: {
        attemptId: expect.stringMatching(UUID),
        checked: false,
        explanation: null,
        isCorrect: false,
        words: [],
        wordsToPractice: [],
      },
      status: "graded",
    });

    await expect(db.$count(tables.attempts, eq(tables.attempts.stepId, step.id))).resolves.toBe(0);
    await expect(db.$count(tables.mistakes, eq(tables.mistakes.stepId, step.id))).resolves.toBe(0);
  });

  it("doesn't score a take on a screen whose sentence a fix changed during the open run", async () => {
    const [user, { lesson, sentence, steps }] = await Promise.all([
      userFixture(),
      languageLessonFixture(),
    ]);

    const step = steps.find((candidate) => candidate.kind === "spokenAnswer");
    mockSession(user.id);

    await lessonRunFixture({ lessonId: lesson.id, userId: user.id });

    await appliedFixFixture({
      changes: [
        {
          fields: [
            {
              after: "How much is the monthly rent?",
              before: sentence.sentence,
              field: "sentence",
            },
          ],
          id: sentence.id,
          model: "Sentence",
          op: "set",
        },
      ],
      unit: "sentence",
      unitId: sentence.id,
    });

    mockTranscript("How much is it");
    mockExplanation('Ouvimos "it".');

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step?.id ?? "" }),
    ).resolves.toMatchObject({ grade: { checked: false }, status: "graded" });

    await expect(db.$count(tables.attempts, eq(tables.attempts.stepId, step!.id))).resolves.toBe(0);
  });

  it("grades a sentence said as expected and records the attempt, for guests too", async () => {
    const [step, guest] = await Promise.all([createSpokenStep(), userFixture()]);
    mockGuestSession(guest.id);
    mockTranscript("How much is the rent");

    const result = await gradeSpokenAnswer({
      audio: AUDIO,
      fields: { ...FIELDS, usedHelp: true },
      stepId: step.id,
    });

    expect(result.status).toBe("graded");

    const grade = result.status === "graded" ? result.grade : null;

    expect(grade).toMatchObject({
      explanation: null,
      isCorrect: true,
      score: 1,
      wordsToPractice: [],
    });

    expect(explainSpokenAnswer).not.toHaveBeenCalled();

    expect(gradingTranscriptions()).toStrictEqual([[expect.objectContaining({ language: "en" })]]);
    expect(gradingTranscriptions()[0]?.[0]?.model).toBeUndefined();

    const attempt = foundRow(
      await db.query.attempts.findFirst({ where: { id: foundRow(grade).attemptId } }),
    );

    expect(attempt).toMatchObject({
      answer: { kind: "spoken", transcript: "How much is the rent", usedHelp: true },
      durationMs: 2400,
      evidence: "guided",
      isCorrect: true,
      skillId: step.skillId,
      stepId: step.id,
      targetLanguage: "en",
      userId: guest.id,
    });
  });

  it.each(["recording", "typed"])(
    "returns the closing attempt after a right %s answer without recording a miss or changing evidence",
    async (source) => {
      const [step, learner] = await Promise.all([
        createSpokenStep(),
        userFixture(),
        aiOrganizationFixture(),
      ]);

      mockSession(learner.id);
      const run = await lessonRunFixture({ lessonId: step.lessonId, userId: learner.id });

      if (source === "recording") {
        mockTranscript(TARGET_TEXT);
        await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });
      } else {
        await checkLessonStep({
          input: {
            answer: { kind: "spokenAnswer", text: TARGET_TEXT },
            durationMs: 2400,
            runId: run.id,
            timeZone: FIELDS.timeZone,
          },
          stepId: step.id,
        });
      }

      const closing = foundRow(
        await db.query.attempts.findFirst({ where: { stepId: step.id, userId: learner.id } }),
      );

      expect(closing.isCorrect).toBe(true);

      const before = await Promise.all([
        db.query.attempts.findMany({ where: { userId: learner.id } }),
        db.query.languageSkillLevels.findMany({ where: { userId: learner.id } }),
        db.query.learnerSkills.findMany({ where: { userId: learner.id } }),
      ]);

      mockTranscript("How much is the hent?");
      mockExplanation('Ouvimos "hent".');
      const refused = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

      expect(refused).toMatchObject({
        grade: { attemptId: closing.id, isCorrect: false, transcript: "How much is the hent?" },
        status: "graded",
      });

      const after = await Promise.all([
        db.query.attempts.findMany({ where: { userId: learner.id } }),
        db.query.languageSkillLevels.findMany({ where: { userId: learner.id } }),
        db.query.learnerSkills.findMany({ where: { userId: learner.id } }),
      ]);

      expect(after).toStrictEqual(before);

      await expect(
        db.$count(tables.mistakes, eq(tables.mistakes.userId, learner.id)),
      ).resolves.toBe(0);

      await expect(
        db.$count(tables.pronunciationReviews, eq(tables.pronunciationReviews.userId, learner.id)),
      ).resolves.toBe(0);
    },
  );

  it("returns the third saved attempt when a recording exceeds the progress window's cap", async () => {
    const [step, learner] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(learner.id);
    await lessonRunFixture({ lessonId: step.lessonId, userId: learner.id });
    mockExplanation("Diga a frase inteira.");

    const results = await [1, 2, 3, 4].reduce<
      Promise<Awaited<ReturnType<typeof gradeSpokenAnswer>>[]>
    >(async (earlier) => {
      const saved = await earlier;
      mockTranscript("How much?");
      return [...saved, await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id })];
    }, Promise.resolve([]));

    expect(results.every((result) => result.status === "graded")).toBe(true);

    const attemptIds = results.flatMap((result) =>
      result.status === "graded" ? [result.grade.attemptId] : [],
    );

    expect(new Set(attemptIds)).toHaveLength(3);
    expect(attemptIds[3]).toBe(attemptIds[2]);

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, learner.id))).resolves.toBe(
      3,
    );

    const evidence = foundRow(
      await db.query.languageSkillLevels.findFirst({ where: { userId: learner.id } }),
    );

    expect(evidence.windowTotal).toBe(3);
  });

  it("checks word by word when the transcriber refuses the language", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);

    secondHears = "How much is the tent?";

    vi.mocked(transcribeSpeech).mockRejectedValueOnce(
      new Error("Language code 'ga' is not recognized."),
    );

    judgeHears({
      transcript: TARGET_TEXT,
      words: TARGET_TEXT.split(" ").map((text) => ({
        heard: null,
        issue: null,
        status: "correct" as const,
        text,
      })),
    });

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(result).toMatchObject({ grade: { isCorrect: true }, status: "graded" });

    expectJudgedWith(
      expect.objectContaining({
        expectedText: TARGET_TEXT,
        learnerLanguage: "pt",
        mediaType: AUDIO.mediaType,
      }),
    );
  });

  it("admits a failed recording again only when the learner still has help left", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockGuestSession(user.id);
    const fields = { ...FIELDS, attemptId: crypto.randomUUID() };
    const send = () => gradeSpokenAnswer({ audio: AUDIO, fields, stepId: step.id });
    vi.mocked(transcribeSpeech).mockRejectedValueOnce(new Error("OpenAI is down"));
    secondHears = "";

    await expect(send()).rejects.toThrow("Nobody could listen");
    await expect(db.$count(tables.attempts, eq(tables.attempts.stepId, step.id))).resolves.toBe(0);

    const usage = foundRow(
      await db.query.usageRecords.findFirst({ where: { kind: "assist", userId: user.id } }),
    );

    expect(usage.releasedAt).not.toBeNull();
    expect(usage.costMicros).toBeGreaterThan(0);
    expect(usage.guestSpendMicros).toBe(usage.costMicros);

    await usageRecordsFixture({
      count: GUEST_OUT_OF_HELP.limit.limit,
      createdAt: new Date(),
      kind: "assist",
      userId: user.id,
    });

    await expect(send()).resolves.toStrictEqual(GUEST_OUT_OF_HELP);
    expect(gradingTranscriptions()).toHaveLength(1);

    await expect(db.$count(tables.workClaims, eq(tables.workClaims.userId, user.id))).resolves.toBe(
      0,
    );
  });

  it("returns the slip only for the graded take, never the saved verdict on a retry", async () => {
    const [step, learner] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(learner.id);
    const text = "How much is the tent?";
    mockTranscript(text);
    mockExplanation("Try rent.");

    vi.mocked(transcribeWithAzureSpeech).mockResolvedValueOnce({
      data: {
        text,
        words: text
          .split(" ")
          .map((word, index) => ({ endMs: (index + 1) * 200, startMs: index * 200, text: word })),
      },
    } as Awaited<ReturnType<typeof transcribeWithAzureSpeech>>);

    const fields = { ...FIELDS, attemptId: crypto.randomUUID() };
    const send = () => gradeSpokenAnswer({ audio: AUDIO, fields, stepId: step.id });
    const first = await send();

    expect(first).toMatchObject({
      grade: {
        wordsToPractice: [{ heard: "tent", takeClip: { endMs: 1000, startMs: 800 }, text: "rent" }],
      },
    });

    const replay = await send();

    expect(replay).toMatchObject({ grade: { wordsToPractice: [{ heard: "tent" }] } });

    expect(replay.status === "graded" && replay.grade.wordsToPractice[0]).not.toHaveProperty(
      "takeClip",
    );
  });

  it("gives each word to practice its native audio, respelling and tip", async () => {
    const word = `quay${crypto.randomUUID().replaceAll(/[\d-]/gu, "")}`;

    const [organization, learner, skill, lesson] = await Promise.all([
      organizationFixture(),
      userFixture(),
      skillFixture(),
      libraryLessonFixture({ language: "pt", targetLanguage: "en" }),
    ]);

    const [step] = await Promise.all([
      libraryStepFixture({
        content: {
          language: "en",
          prompt: "Pergunte onde fica o cais.",
          targetText: `Where is the ${word} and the bus?`,
        },
        kind: "spokenAnswer",
        lessonId: lesson.id,
        skillId: skill.id,
      }),
      db
        .insert(tables.words)
        .values({
          audioUrl: `https://audio.test/${word}.mp3`,
          organizationId: organization.id,
          targetLanguage: "en",
          word,
        })
        .returning()
        .then(foundRow)
        .then((saved) =>
          db
            .insert(tables.wordPronunciations)
            .values({
              pronunciation: "kii",
              tip: "Soa como a letra K dita em inglês.",
              userLanguage: "pt",
              wordId: saved.id,
            }),
        ),
    ]);

    mockSession(learner.id);
    // Each keeps about half of its word, too little to be that word misheard.
    const saidWord = word.slice(Math.floor(word.length * 0.45));
    mockTranscript(`Where is the ${saidWord} and the rubs?`);

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(result.status === "graded" && result.grade.wordsToPractice).toStrictEqual([
      {
        audioUrl: `https://audio.test/${word}.mp3`,
        heard: saidWord,
        respelling: "kii",
        romanization: null,
        status: "different",
        text: word,
        tip: "Soa como a letra K dita em inglês.",
      },
      {
        audioUrl: null,
        heard: "rubs",
        respelling: null,
        romanization: null,
        status: "different",
        text: "bus",
        tip: null,
      },
    ]);

    expect(explainSpokenAnswer).not.toHaveBeenCalled();
  });

  it("shows a tip only for the close words the judge heard wrong", async () => {
    const step = await createSpokenStep();
    const transcript = "How much is thee Hent?";

    const words = matchSpokenAnswer({
      expected: TARGET_TEXT,
      heard: transcript,
      language: "en",
    }).words.map((word) => ({ ...word, issue: null }));

    const correct = { heard: null, issue: null, status: "correct" as const, text: "the" };

    vi.mocked(explainSpokenAnswer).mockImplementation(async ({ words: [word] }) =>
      taskResult({ explanation: `Treine ${word?.expected}` }),
    );

    async function take(verdict: typeof words) {
      await signInLearner();
      mockTranscript(transcript);

      vi.mocked(assessPronunciation).mockImplementation(async () => {
        await Promise.all(started);

        return { data: { transcript, words: verdict } } as Awaited<
          ReturnType<typeof assessPronunciation>
        >;
      });

      const fields = { ...FIELDS, attemptId: crypto.randomUUID() };
      const send = () => gradeSpokenAnswer({ audio: AUDIO, fields, stepId: step.id });
      const result = await send();

      await expect(send()).resolves.toStrictEqual(result);

      return result;
    }

    const both = await take(words);
    const rentOnly = await take(words.with(3, correct));

    expect(both).toMatchObject({ grade: { explanation: "Treine the Treine rent" } });
    expect(rentOnly).toMatchObject({ grade: { explanation: "Treine rent" } });

    expect(explainSpokenAnswer).toHaveBeenCalledTimes(2);
  });

  it("takes another phrase with the same meaning said from memory, whether they were taught it or not", async () => {
    const [organization, lesson] = await Promise.all([
      organizationFixture(),
      libraryLessonFixture({ language: "en", targetLanguage: "sr" }),
    ]);

    const [asked, taught] = await Promise.all(
      ["Хвала вам", "Добро, хвала. А Ви?"].map((sentence) =>
        sentenceFixture({ organizationId: organization.id, sentence, targetLanguage: "sr" }),
      ),
    );

    const provenance = { model: "test", promptVersion: "test", runId: crypto.randomUUID() };

    await db.insert(tables.lessonSentences).values(
      [
        { sentence: asked, translation: "Thank you" },
        { sentence: taught, translation: "Fine, thank you. And you?" },
      ].flatMap(({ sentence, translation }, position) =>
        sentence
          ? [
              {
                explanation: "",
                lessonId: lesson.id,
                position,
                sentenceId: sentence.id,
                translation,
                ...provenance,
              },
            ]
          : [],
      ),
    );

    const step = await libraryStepFixture({
      content: {
        language: "sr",
        prompt: "Thank you",
        targetText: "Хвала вам",
        translation: "Thank you",
      },
      kind: "spokenAnswer",
      lessonId: lesson.id,
      sentenceId: asked?.id,
    });

    await signInLearner();
    mockTranscript("Hvala.");

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: { ...FIELDS, usedHelp: false }, stepId: step.id }),
    ).resolves.toMatchObject({ grade: { isCorrect: true, transcript: "Hvala." } });

    mockTranscript("Захваљујем.");

    vi.mocked(gradeTypedAnswer).mockResolvedValueOnce(
      typedGrade({ feedback: "", isCorrect: true, score: 1 }),
    );

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: { ...FIELDS, usedHelp: false }, stepId: step.id }),
    ).resolves.toMatchObject({ grade: { isCorrect: true, score: 1, wordsToPractice: [] } });

    mockTranscript("Dobar vam.");

    vi.mocked(gradeTypedAnswer).mockResolvedValueOnce(
      typedGrade({ feedback: "", isCorrect: false, score: 0 }),
    );

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: { ...FIELDS, usedHelp: false }, stepId: step.id }),
    ).resolves.toMatchObject({
      grade: { explanation: null, isCorrect: false, wordsToPractice: [] },
    });
  });

  it("explains a mistake once and reuses it for the next learner who says the same thing", async () => {
    const [step, learner, nextLearner] = await Promise.all([
      createSpokenStep(),
      userFixture(),
      userFixture(),
    ]);

    await db
      .insert(tables.answerExplanations)
      .values({
        explanation: "An older tip with no word verdict.",
        language: "pt",
        model: "test",
        normalizedAnswer: "how much is the hent",
        promptVersion: "test",
        runId: crypto.randomUUID(),
        stepId: step.id,
      });

    mockSession(learner.id);
    mockTranscript("How much is the hent?");
    mockExplanation('Ouvimos "hent". Comece "rent" com a língua curvada para trás.');
    const flush = runDeferredWork();

    const first = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    mockSession(nextLearner.id);
    mockTranscript("how much is the hent");

    const second = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(explainSpokenAnswer).toHaveBeenCalledOnce();

    expect(vi.mocked(explainSpokenAnswer).mock.calls[0]?.[0]).toMatchObject({
      expectedSentence: TARGET_TEXT,
      learnerLanguage: "pt",
      targetLanguage: "en",
      words: [{ expected: "rent", heard: "hent" }],
    });

    for (const result of [first, second]) {
      expect(result).toMatchObject({
        grade: {
          explanation: 'Ouvimos "hent". Comece "rent" com a língua curvada para trás.',
          isCorrect: false,
          score: 0.8,
          wordsToPractice: [expect.objectContaining({ heard: "hent", text: "rent" })],
        },
        status: "graded",
      });
    }

    await flush();

    const tip = { skill_id: step.skillId, target_language: "en" };

    expect(sentTips()).toHaveLength(2);

    expect(sentTips()).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ distinctId: learner.id, properties: tip }),
        expect.objectContaining({ distinctId: nextLearner.id, properties: tip }),
      ]),
    );

    await moveOnFromHeldTakes(nextLearner.id);

    const mistake = foundRow(
      await db.query.mistakes.findFirst({ where: { stepId: step.id, userId: nextLearner.id } }),
    );

    expect(mistake.snapshot).toMatchObject({
      answer: "how much is the hent",
      correctAnswer: TARGET_TEXT,
      format: "spoken",
    });
  });

  it("still grades the answer when the explanation can't be written", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);
    mockTranscript("How much is the hent?");
    vi.mocked(explainSpokenAnswer).mockRejectedValueOnce(new Error("provider down"));
    const flush = runDeferredWork();

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });
    await flush();

    expect(result).toMatchObject({ grade: { explanation: null, isCorrect: false } });
    expect(sentTips()).toStrictEqual([]);

    await expect(
      db.$count(tables.answerExplanations, eq(tables.answerExplanations.stepId, step.id)),
    ).resolves.toBe(0);
  });

  it("asks a guest who used today's help to sign up before calling any model", async () => {
    const step = await createSpokenStep();
    await useGuestOutOfHelp();

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id }),
    ).resolves.toStrictEqual(GUEST_OUT_OF_HELP);

    expect(transcribeSpeech).not.toHaveBeenCalled();
  });

  it("asks to try again without recording anything when no words were heard", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);
    mockTranscript("");
    secondHears = "";

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id }),
    ).resolves.toStrictEqual({ status: "noSpeech" });

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(0);
  });

  it("asks again as a missed start when the mic started too late to hear any of the sentence", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);
    mockTranscript("");

    await expect(
      gradeSpokenAnswer({
        audio: AUDIO,
        fields: { ...FIELDS, micStartupMs: 1000 },
        stepId: step.id,
      }),
    ).resolves.toStrictEqual({ status: "missedStart" });
  });

  it("replays a missed start without saving progress or generating an explanation", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);
    mockTranscript("Much is the rent?");
    const fields = { ...FIELDS, attemptId: crypto.randomUUID() };

    await expect(
      gradeSpokenAnswer({
        audio: AUDIO,
        fields: { ...fields, micStartupMs: 400 },
        stepId: step.id,
      }),
    ).resolves.toStrictEqual({ status: "missedStart" });

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields, stepId: step.id }),
    ).resolves.toStrictEqual({ status: "missedStart" });

    expect(gradingTranscriptions()).toHaveLength(1);
    expect(explainSpokenAnswer).not.toHaveBeenCalled();

    await Promise.all([
      expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(0),
      expect(db.$count(tables.mistakes, eq(tables.mistakes.userId, user.id))).resolves.toBe(0),
      expect(
        db.$count(tables.pronunciationReviews, eq(tables.pronunciationReviews.userId, user.id)),
      ).resolves.toBe(0),
      expect(
        db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
      ).resolves.toBe(1),
    ]);
  });

  it("links the attempt to the learner's own study session only", async () => {
    const [ownStep, foreignStep, learner, other] = await Promise.all([
      createSpokenStep(),
      createSpokenStep(),
      userFixture(),
      userFixture(),
    ]);

    const [ownSession, otherSession] = await Promise.all([
      studySessionFixture({ userId: learner.id }),
      studySessionFixture({ userId: other.id }),
    ]);

    mockSession(learner.id);
    mockTranscript(TARGET_TEXT);
    mockTranscript(TARGET_TEXT);

    const own = await gradeSpokenAnswer({
      audio: AUDIO,
      fields: { ...FIELDS, studySessionId: ownSession.id },
      stepId: ownStep.id,
    });

    const foreign = await gradeSpokenAnswer({
      audio: AUDIO,
      fields: { ...FIELDS, studySessionId: otherSession.id },
      stepId: foreignStep.id,
    });

    const attempts = await db.query.attempts.findMany({
      where: {
        id: {
          in: [own, foreign].flatMap((result) =>
            result.status === "graded" ? [result.grade.attemptId] : [],
          ),
        },
      },
    });

    expect(attempts).toHaveLength(2);

    expect(attempts.map((attempt) => attempt.studySessionId)).toStrictEqual(
      expect.arrayContaining([ownSession.id, null]),
    );
  });

  it("brings the words that sounded different back as pronunciation reviews", async () => {
    const [step, learner] = await Promise.all([
      createSpokenStep(),
      userFixture(),
      aiOrganizationFixture(),
    ]);

    mockSession(learner.id);
    mockTranscript("How much is the hent?");
    mockExplanation('Ouvimos "hent".');

    await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });
    await moveOnFromHeldTakes(learner.id);

    const reviews = await db.query.pronunciationReviews.findMany({
      where: { userId: learner.id },
      with: { word: true },
    });

    expect(reviews.map((review) => review.word.word.toLowerCase())).toStrictEqual(["rent"]);
    expect(reviews[0]).toMatchObject({ language: "en", stage: 0, userLanguage: "pt" });
    expect(reviews[0]?.dueAt?.getTime()).toBeGreaterThan(Date.now());

    const owed = await listOwed(learner.id);
    const silent = reviews.filter((review) => !review.word.audioUrl).map((review) => review.wordId);

    expect(owed.filter((row) => row.kind === "voiceWord").map((row) => row.key)).toStrictEqual(
      silent,
    );
  });
});
