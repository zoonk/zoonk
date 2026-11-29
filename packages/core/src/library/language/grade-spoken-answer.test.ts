import { readFileSync } from "node:fs";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { assessPronunciation } from "@zoonk/ai/tasks/language/assess-pronunciation";
import { explainSpokenAnswer } from "@zoonk/ai/tasks/language/explain-spoken-answer";
import {
  NO_SPEECH_CHECK_MODEL,
  transcribeSpeech,
} from "@zoonk/ai/tasks/language/transcribe-speech";
import { prisma } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { aiOrganizationFixture, organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { wordFixture, wordPronunciationFixture } from "@zoonk/testing/fixtures/words";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { listOwed } from "../../_test-utils/follow-ups";
import { GUEST_OUT_OF_HELP, useGuestOutOfHelp } from "../../_test-utils/guest-out-of-help";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { gradingTranscriptions } from "../../_test-utils/transcriptions";
import { trackServerEvent } from "../../analytics/server";
import * as languageEvidence from "../../language/levels/record-language-evidence";
import { lessonRunFixture } from "../../lesson-player/_test-utils/lesson-run-fixture";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { appliedFixFixture } from "../../staff/content-fixes/_test-utils/applied-fix";
import { toJson } from "../../staff/content-fixes/_utils/resolved-change";
import { gradeSpokenAnswer } from "./grade-spoken-answer";
import { matchSpokenAnswer } from "./spoken-answer-match";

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

/** Unless a test says otherwise, the recording judge hears what the transcript says. */
function judgeAgreesWithTranscript() {
  vi.mocked(assessPronunciation).mockImplementation(
    async ({ expectedText, language, transcriberHeard }) => {
      const heard = transcriberHeard ?? "";
      const { words } = matchSpokenAnswer({ expected: expectedText, heard, language });

      return {
        data: { transcript: heard, words: words.map((word) => ({ ...word, issue: null })) },
      } as Awaited<ReturnType<typeof assessPronunciation>>;
    },
  );
}

const queuedTranscripts: string[] = [];

/** What the no-speech check hears; any text means someone spoke. */
let noSpeechCheckHears: string;

function mockTranscript(text: string) {
  queuedTranscripts.push(text);
}

/** The default transcriber writes the queued transcripts in order; the no-speech check hears speech. */
function transcribeQueued() {
  queuedTranscripts.length = 0;
  noSpeechCheckHears = "mm";

  vi.mocked(transcribeSpeech).mockImplementation(async ({ model }) => {
    const text = model === NO_SPEECH_CHECK_MODEL ? noSpeechCheckHears : queuedTranscripts.shift();

    if (text === undefined) {
      throw new Error("No transcript queued");
    }

    return {
      data: { text },
      provenance: {
        generatedAt: new Date().toISOString(),
        latencyMs: 1,
        model: model ?? "openai/gpt-transcribe",
        promptVersion: "test",
        provider: "openai",
        requestedModel: model ?? "openai/gpt-transcribe",
        runId: crypto.randomUUID(),
        usage: {},
      },
    };
  });
}

function mockExplanation(explanation: string) {
  vi.mocked(explainSpokenAnswer).mockResolvedValueOnce({
    data: { explanation },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-6-luna",
      promptVersion: "test",
      provider: "openai",
      requestedModel: "openai/gpt-6-luna",
      runId: crypto.randomUUID(),
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

async function createSpokenStep(lesson: Parameters<typeof libraryLessonFixture>[0] = {}) {
  const [createdLesson, skill] = await Promise.all([
    libraryLessonFixture({ language: "pt", targetLanguage: "en", ...lesson }),
    skillFixture(),
  ]);

  return libraryStepFixture({
    content: {
      language: "en",
      prompt: "Pergunte quanto é o aluguel.",
      targetText: TARGET_TEXT,
      translation: "Quanto é o aluguel?",
    },
    kind: "spokenAnswer",
    lessonId: createdLesson.id,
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
      prisma.attempt.count({ where: { stepId: step.id, userId: user.id } }),
    ).resolves.toBe(1);

    await expect(
      prisma.usageRecord.count({ where: { kind: "assist", userId: user.id } }),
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
      .spyOn(languageEvidence, "loadLanguageStepEvidence")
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

    await prisma.step.update({
      data: {
        content: {
          language: "zh",
          prompt: "Say the name.",
          romanization: "Wǒ jiào Lín Fāng",
          targetText: "我叫林芳",
        },
      },
      where: { id: step.id },
    });

    mockSession(user.id);
    mockTranscript("我叫林方。");

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(result).toMatchObject({
      grade: { isCorrect: true, score: 1, transcript: "我叫林方。", wordsToPractice: [] },
      status: "graded",
    });

    expect(assessPronunciation).not.toHaveBeenCalled();
    await expect(prisma.mistake.count({ where: { userId: user.id } })).resolves.toBe(0);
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

    await prisma.step.update({ data: { content: fixed }, where: { id: step.id } });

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

    await expect(prisma.attempt.count({ where: { stepId: step.id } })).resolves.toBe(0);
    await expect(prisma.mistake.count({ where: { stepId: step.id } })).resolves.toBe(0);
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

    await expect(prisma.attempt.count({ where: { stepId: step?.id } })).resolves.toBe(0);
  });

  it("grades a sentence said as expected and records the attempt, for guests too", async () => {
    const [step, guest] = await Promise.all([createSpokenStep(), userFixture()]);
    mockGuestSession(guest.id);
    mockTranscript("How much is the rent");

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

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

    const attempt = await prisma.attempt.findUniqueOrThrow({ where: { id: grade?.attemptId } });

    expect(attempt).toMatchObject({
      answer: { kind: "spoken", transcript: "How much is the rent" },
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

      const closing = await prisma.attempt.findFirstOrThrow({
        where: { stepId: step.id, userId: learner.id },
      });

      expect(closing.isCorrect).toBe(true);

      const before = await Promise.all([
        prisma.attempt.findMany({ where: { userId: learner.id } }),
        prisma.languageSkillLevel.findMany({ where: { userId: learner.id } }),
        prisma.learnerSkill.findMany({ where: { userId: learner.id } }),
      ]);

      mockTranscript("How much is the hent?");
      mockExplanation('Ouvimos "hent".');
      const refused = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

      expect(refused).toMatchObject({
        grade: { attemptId: closing.id, isCorrect: false, transcript: "How much is the hent?" },
        status: "graded",
      });

      const after = await Promise.all([
        prisma.attempt.findMany({ where: { userId: learner.id } }),
        prisma.languageSkillLevel.findMany({ where: { userId: learner.id } }),
        prisma.learnerSkill.findMany({ where: { userId: learner.id } }),
      ]);

      expect(after).toStrictEqual(before);
      await expect(prisma.mistake.count({ where: { userId: learner.id } })).resolves.toBe(0);

      await expect(
        prisma.pronunciationReview.count({ where: { userId: learner.id } }),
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
    await expect(prisma.attempt.count({ where: { userId: learner.id } })).resolves.toBe(3);

    const evidence = await prisma.languageSkillLevel.findFirstOrThrow({
      where: { userId: learner.id },
    });

    expect(evidence.windowTotal).toBe(3);
  });

  it("checks word by word when the transcriber refuses the language", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);

    vi.mocked(transcribeSpeech).mockRejectedValueOnce(
      new Error("Language code 'ga' is not recognized."),
    );

    vi.mocked(assessPronunciation).mockResolvedValueOnce({
      data: {
        transcript: TARGET_TEXT,
        words: TARGET_TEXT.split(" ").map((text) => ({
          heard: null,
          issue: null,
          status: "correct" as const,
          text,
        })),
      },
    } as Awaited<ReturnType<typeof assessPronunciation>>);

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(result).toMatchObject({ grade: { isCorrect: true }, status: "graded" });

    expect(assessPronunciation).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ expectedText: TARGET_TEXT, mediaType: AUDIO.mediaType }),
    );
  });

  it("checks word by word when the transcript writes spelled-out letter names as letters", async () => {
    const spelled = "Emma si scrive: e, emme, emme, a";
    const user = await userFixture();
    const step = await createSpokenStep({ language: "pt", targetLanguage: "it" });

    await prisma.step.update({
      data: {
        content: {
          language: "it",
          prompt: "Soletre o nome Emma usando os nomes italianos das letras.",
          targetText: spelled,
          translation: "Emma se escreve: e, eme, eme, a",
        },
      },
      where: { id: step.id },
    });

    mockSession(user.id);
    mockTranscript("Emma si scrive E, M, M, A.");

    vi.mocked(assessPronunciation).mockResolvedValueOnce({
      data: {
        transcript: spelled,
        words: spelled
          .split(" ")
          .map((text) => ({ heard: null, issue: null, status: "correct" as const, text })),
      },
    } as Awaited<ReturnType<typeof assessPronunciation>>);

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(result).toMatchObject({
      grade: { isCorrect: true, transcript: spelled },
      status: "graded",
    });

    expect(assessPronunciation).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ expectedText: spelled, language: "it" }),
    );
  });

  it("checks word by word when the transcript writes a number differently from the sentence", async () => {
    const sentence = "My phone number is 234-555-0123";
    const said = "My phone number is two three four five five five one, zero one two three.";
    const user = await userFixture();
    const step = await createSpokenStep();

    await prisma.step.update({
      data: {
        content: {
          language: "en",
          prompt: "Diga o seu número de telefone.",
          targetText: sentence,
          translation: "Meu número de telefone é 234-555-0123",
        },
      },
      where: { id: step.id },
    });

    mockSession(user.id);
    mockTranscript(said);

    vi.mocked(assessPronunciation).mockResolvedValueOnce({
      data: {
        transcript: said,
        words: sentence
          .split(" ")
          .map((text) => ({ heard: null, issue: null, status: "correct" as const, text })),
      },
    } as Awaited<ReturnType<typeof assessPronunciation>>);

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(result).toMatchObject({
      grade: { explanation: null, isCorrect: true },
      status: "graded",
    });

    expect(assessPronunciation).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ expectedText: sentence, language: "en" }),
    );

    expect(explainSpokenAnswer).not.toHaveBeenCalled();
  });

  it("fails instead of grading when neither check can hear the answer", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);

    vi.mocked(transcribeSpeech).mockRejectedValueOnce(new Error("OpenAI is down"));
    vi.mocked(assessPronunciation).mockRejectedValueOnce(new Error("Gemini is down"));

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id }),
    ).rejects.toThrow("Gemini is down");

    await expect(prisma.attempt.count({ where: { stepId: step.id } })).resolves.toBe(0);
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
          targetText: `Where is the ${word} and the train?`,
        },
        kind: "spokenAnswer",
        lessonId: lesson.id,
        skillId: skill.id,
      }),
      prisma.word.create({
        data: {
          audioUrl: `https://audio.test/${word}.mp3`,
          organizationId: organization.id,
          pronunciations: {
            create: {
              pronunciation: "kii",
              tip: "Soa como a letra K dita em inglês.",
              userLanguage: "pt",
            },
          },
          targetLanguage: "en",
          word,
        },
      }),
    ]);

    mockSession(learner.id);
    mockTranscript("Where is the key and the rain?");
    mockExplanation('Ouvimos "key" e "rain".');

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(result.status === "graded" && result.grade.wordsToPractice).toStrictEqual([
      {
        audioUrl: `https://audio.test/${word}.mp3`,
        heard: "key",
        respelling: "kii",
        status: "different",
        text: word,
        tip: "Soa como a letra K dita em inglês.",
      },
      {
        audioUrl: null,
        heard: "rain",
        respelling: null,
        status: "different",
        text: "train?",
        tip: null,
      },
    ]);

    expect(vi.mocked(explainSpokenAnswer).mock.calls.at(-1)?.[0]).toMatchObject({
      words: [
        { expected: word, heard: "key", respelling: "kii" },
        { expected: "train?", heard: "rain" },
      ],
    });
  });

  it("gives a word to practice the respelling and tip of the same saved guide", async () => {
    const word = `thanks${crypto.randomUUID().replaceAll(/[^a-f]/gu, "")}`;

    const [organization, learner, skill, lesson] = await Promise.all([
      organizationFixture(),
      userFixture(),
      skillFixture(),
      libraryLessonFixture({ language: "pt", targetLanguage: "en" }),
    ]);

    const step = await libraryStepFixture({
      content: { language: "en", prompt: "Agradeça.", targetText: `${word} a lot` },
      kind: "spokenAnswer",
      lessonId: lesson.id,
      skillId: skill.id,
    });

    const savedAt = new Date();
    const [olderId, newerId] = [crypto.randomUUID(), crypto.randomUUID()].toSorted();

    const capitalized = await wordFixture({
      createdAt: savedAt,
      id: newerId,
      organizationId: organization.id,
      targetLanguage: "en",
      word: word.charAt(0).toUpperCase() + word.slice(1),
    });

    const lowercase = await wordFixture({
      createdAt: savedAt,
      id: olderId,
      organizationId: organization.id,
      targetLanguage: "en",
      word,
    });

    await Promise.all([
      wordPronunciationFixture({
        pronunciation: "FENKS",
        userLanguage: "pt",
        wordId: lowercase.id,
      }),
      wordPronunciationFixture({
        pronunciation: "THENKS",
        tip: "Use o 'th', não o 'f'.",
        userLanguage: "pt",
        wordId: capitalized.id,
      }),
    ]);

    mockSession(learner.id);
    mockTranscript("fanks a lot");
    mockExplanation('Ouvimos "fanks".');

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });

    expect(result.status === "graded" && result.grade.wordsToPractice).toMatchObject([
      { respelling: "FENKS", text: word, tip: null },
    ]);
  });

  it("explains a mistake once and reuses it for the next learner who says the same thing", async () => {
    const [step, learner, nextLearner] = await Promise.all([
      createSpokenStep(),
      userFixture(),
      userFixture(),
    ]);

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
      words: [{ expected: "rent?", heard: "hent" }],
    });

    for (const result of [first, second]) {
      expect(result).toMatchObject({
        grade: {
          explanation: 'Ouvimos "hent". Comece "rent" com a língua curvada para trás.',
          isCorrect: false,
          score: 0.8,
          wordsToPractice: [expect.objectContaining({ heard: "hent", text: "rent?" })],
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

    const mistake = await prisma.mistake.findFirstOrThrow({
      where: { stepId: step.id, userId: nextLearner.id },
    });

    expect(mistake.snapshot).toMatchObject({
      answer: "how much is the hent",
      correctAnswer: TARGET_TEXT,
      format: "spoken",
    });
  });

  it("still grades the answer when the explanation can't be written", async () => {
    const [step, user] = await Promise.all([createSpokenStep(), userFixture()]);
    mockSession(user.id);
    mockTranscript("How much is the hand?");
    vi.mocked(explainSpokenAnswer).mockRejectedValueOnce(new Error("provider down"));
    const flush = runDeferredWork();

    const result = await gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id });
    await flush();

    expect(result).toMatchObject({ grade: { explanation: null, isCorrect: false } });
    expect(sentTips()).toStrictEqual([]);
    await expect(prisma.answerExplanation.count({ where: { stepId: step.id } })).resolves.toBe(0);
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
    noSpeechCheckHears = "";

    await expect(
      gradeSpokenAnswer({ audio: AUDIO, fields: FIELDS, stepId: step.id }),
    ).resolves.toStrictEqual({ status: "noSpeech" });

    await expect(prisma.attempt.count({ where: { userId: user.id } })).resolves.toBe(0);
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
      expect(prisma.attempt.count({ where: { userId: user.id } })).resolves.toBe(0),
      expect(prisma.mistake.count({ where: { userId: user.id } })).resolves.toBe(0),
      expect(prisma.pronunciationReview.count({ where: { userId: user.id } })).resolves.toBe(0),
      expect(
        prisma.usageRecord.count({ where: { kind: "assist", userId: user.id } }),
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

    const attempts = await prisma.attempt.findMany({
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

    const reviews = await prisma.pronunciationReview.findMany({
      include: { word: true },
      where: { userId: learner.id },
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
