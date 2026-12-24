import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { assessPronunciation } from "@zoonk/ai/tasks/language/assess-pronunciation";
import { explainSpokenAnswer } from "@zoonk/ai/tasks/language/explain-spoken-answer";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { type TransactionClient, prisma } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { sentenceFixture, wordFixture } from "@zoonk/testing/fixtures/words";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { assert, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { answerPronunciationReview } from "../../language/pronunciation/answer-pronunciation-review";
import { gradeSpokenAnswer } from "../../library/language/grade-spoken-answer";
import { matchSpokenAnswer } from "../../library/language/spoken-answer-match";
import { toSnapshotInput } from "../../mistakes/_utils/answer-notebook";
import { loadMistakeReplay } from "../../mistakes/mistake-replay";

export const SENTENCE = "How much is the rent?";
const PROMPT = "Pergunte quanto é o aluguel.";
export const AUDIO = { bytes: ONE_SECOND_RECORDING, mediaType: "audio/webm;codecs=opus" };
export const TIME_ZONE = "America/Sao_Paulo";

/** Other bytes than `AUDIO`, so they hash to something else. */
export const OTHER_AUDIO = {
  bytes: new Uint8Array([...ONE_SECOND_RECORDING.slice(0, -1), 0]),
  mediaType: "audio/webm",
};

/** Every grade hears `heard`: no model runs, and a miss gets a short explanation. */
function hearing(heard: string) {
  vi.mocked(transcribeSpeech).mockImplementation(
    async () =>
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Grading reads only the text.
      ({ data: { text: heard } }) as Awaited<ReturnType<typeof transcribeSpeech>>,
  );

  vi.mocked(assessPronunciation).mockImplementation(async ({ expectedText, language }) => {
    const { words } = matchSpokenAnswer({ expected: expectedText, heard, language });

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Grading reads only the judge's data.
    return {
      data: { transcript: heard, words: words.map((word) => ({ ...word, issue: null })) },
    } as Awaited<ReturnType<typeof assessPronunciation>>;
  });

  vi.mocked(explainSpokenAnswer).mockResolvedValue({
    data: { explanation: 'Ouvimos "hent".' },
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
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Grading never reads the explanation's usage.
    usage: {} as never,
    userPrompt: "",
  });

  vi.mocked(generateLanguageAudio).mockResolvedValue({
    data: null,
    error: new Error("Text-to-speech is unavailable"),
  });
}

/** A Portuguese speaker's English lesson with `count` speaking screens, all with the same skill. */
export async function spokenLesson(count = 1) {
  const [lesson, skill, organization] = await Promise.all([
    libraryLessonFixture({ contentStatus: "completed", language: "pt", targetLanguage: "en" }),
    skillFixture(),
    aiOrganizationFixture(),
  ]);

  const sentence = await sentenceFixture({ organizationId: organization.id, sentence: SENTENCE });

  const steps = await Promise.all(
    Array.from({ length: count }, (_, position) =>
      libraryStepFixture({
        content: {
          language: "en",
          prompt: PROMPT,
          targetText: SENTENCE,
          translation: "Quanto é o aluguel?",
        },
        kind: "spokenAnswer",
        lessonId: lesson.id,
        position,
        sentenceId: sentence.id,
        skillId: skill.id,
      }),
    ),
  );

  return { lesson, skill, steps };
}

/**
 * The database drops the next held take's write, as a lost connection would, after its grade was
 * saved: the take is held inside a transaction, so the write fails there.
 */
export function dropNextHeldTake() {
  const transaction = prisma.$transaction.bind(prisma);
  let dropped = false;

  const dropping = (client: TransactionClient): TransactionClient =>
    new Proxy(client, {
      get: (target, key, receiver): unknown =>
        key === "spokenTake" && !dropped
          ? {
              ...target.spokenTake,
              createMany: () => {
                dropped = true;
                return Promise.reject(new Error("Connection lost"));
              },
            }
          : Reflect.get(target, key, receiver),
    });

  vi.spyOn(prisma, "$transaction").mockImplementation(
    async (callback: (tx: TransactionClient) => Promise<unknown>, options) =>
      transaction((tx) => callback(dropping(tx)), options),
  );
}

/** Says a lesson screen's sentence as `heard`, as a client with a retry key does. */
export async function sayInLesson({
  attemptId = crypto.randomUUID(),
  audio = AUDIO,
  heard,
  stepId,
}: {
  attemptId?: string;
  audio?: typeof AUDIO;
  heard: string;
  stepId: string;
}) {
  hearing(heard);

  const result = await gradeSpokenAnswer({
    audio,
    fields: { attemptId, durationMs: 2400, timeZone: TIME_ZONE },
    stepId,
  });

  assert(result.status === "graded", `Expected a grade, got ${result.status}`);
  return result.grade;
}

/** A notebook mistake on a speaking screen the learner can replay, with the session signed in. */
export async function spokenMistake(userId: string) {
  const { skill, steps } = await spokenLesson();
  const [step] = steps;
  assert(step);

  const snapshot = {
    answer: "How much rent?",
    correctAnswer: SENTENCE,
    question: `${PROMPT}\n\n${SENTENCE}`,
  };

  const mistake = await mistakeFixture({
    createdAt: new Date(Date.now() - MS_PER_DAY),
    skillId: skill.id,
    snapshot,
    stepId: step.id,
    userId,
  });

  mockSession(userId);
  const replay = await loadMistakeReplay({ mistake, userId });

  await prisma.mistake.update({
    data: { snapshot: toSnapshotInput({ ...snapshot, replay }) },
    where: { id: mistake.id },
  });

  return { mistake, skill, step };
}

/** A language learner with a word due to be said again inside "I said <word> today.". */
export async function learnerWithReview({ stage = 1 }: { stage?: number } = {}) {
  const text = `rent${crypto.randomUUID().split("-")[0]}`;

  const [{ goal, user }, organization] = await Promise.all([
    languageGoalFixture(),
    aiOrganizationFixture(),
  ]);

  const word = await wordFixture({
    audioUrl: `https://audio.test/${text}.mp3`,
    organizationId: organization.id,
    targetLanguage: "en",
    word: text,
  });

  const [review] = await Promise.all([
    pronunciationReviewFixture({ stage, userId: user.id, wordId: word.id }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  mockSession(user.id);
  return { goal, review, user, word };
}

/** Says a review's sentence with `heard` in the word's place. */
export async function sayReview({
  attemptId = crypto.randomUUID(),
  goalId,
  heard,
  reviewId,
  roundId,
}: {
  attemptId?: string;
  goalId: string;
  heard: string;
  reviewId: string;
  roundId: string;
}) {
  hearing(`I said ${heard} today.`);

  const result = await answerPronunciationReview({
    audio: AUDIO,
    fields: { attemptId, durationMs: 900, goalId, roundId, timeZone: TIME_ZONE },
    reviewId,
  });

  assert(result.status === "graded", `Expected a grade, got ${result.status}`);
  return result.grade;
}

/** Says a notebook mistake's sentence as `heard`, in a day block when `blockId` is given. */
export async function sayInReplay({
  answerIds = [],
  attemptId = crypto.randomUUID(),
  audio = AUDIO,
  blockId,
  heard,
  mistakeId,
  roundId,
  stepId,
}: {
  answerIds?: string[];
  attemptId?: string;
  audio?: typeof AUDIO;
  blockId?: string;
  heard: string;
  mistakeId: string;
  roundId?: string;
  stepId: string;
}) {
  hearing(heard);

  const result = await gradeSpokenAnswer({
    audio,
    fields: {
      answerIds,
      attemptId,
      blockId,
      durationMs: 2400,
      mistakeId,
      roundId,
      timeZone: TIME_ZONE,
    },
    stepId,
  });

  assert(result.status === "graded", `Expected a grade, got ${result.status}`);
  return result.grade;
}
