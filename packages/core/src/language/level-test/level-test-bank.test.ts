import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import {
  checkLikeTheKeys,
  writtenLevel,
  writtenPart,
} from "@zoonk/ai/tasks/language/_test-utils/level-test-bank";
import { checkLevelTestQuestions } from "@zoonk/ai/tasks/language/check-level-test-questions";
import { generateLevelTestBankPart } from "@zoonk/ai/tasks/language/level-test-bank";
import {
  getLevelTestQuestionBatches,
  writeLevelTestBankParts,
} from "@zoonk/ai/tasks/language/level-test-bank-parts";
import { LEVEL_TEST_LEVELS } from "@zoonk/ai/tasks/language/level-test-levels";
import { type Filter, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../../_test-utils/blob-uploads";
import { useGuestOutOfHelp } from "../../_test-utils/guest-out-of-help";
import { mockSession } from "../../_test-utils/mock-session";
import { tapInLevelTest } from "../../_test-utils/shown-choice";
import { voiceClipLikeWorkflow, voicedClip } from "../../audio/_test-utils/clip-voice";
import { requestSpeechClip } from "../../audio/request-speech-clip";
import { storeSharedSpeechClip } from "../../audio/shared-speech-clips";
import { getSpeechClipKey } from "../../audio/speech-clip-key";
import { answerLanguageLevelTest } from "./answer-language-level-test";
import {
  checkLevelTestBankQuestions,
  claimLevelTestBankCheck,
  keepCheckedLevelTestQuestions,
  listOwedLevelTestBankChecks,
} from "./check-level-test-bank";
import { finishLanguageLevelTest } from "./finish-language-level-test";
import { getLanguageLevelTest } from "./get-language-level-test";
import { LANGUAGE_LEVEL_TEST_OFFER, levelTestBankSchema } from "./level-test-contract";
import { prepareLanguageLevelTest } from "./prepare-language-level-test";
import {
  beginLevelTestAudio,
  listLevelTestPassagesToVoice,
  listOwedLevelTestAudio,
  settleLevelTestAudio,
} from "./prepare-level-test-audio";
import {
  claimLevelTestBank,
  releaseLevelTestBankClaim,
  storeLevelTestBank,
  writeLevelTestBankPart,
} from "./write-level-test-bank";

const TEST_LEVELS = LEVEL_TEST_LEVELS;
const PARTS = [...getLevelTestQuestionBatches(), "confirmations" as const];
const BANK_CALLS = TEST_LEVELS.length * PARTS.length;

function writeLevelTestBankLevel(
  input: Omit<Parameters<typeof writeLevelTestBankPart>[0], "part" | "wait">,
) {
  return writeLevelTestBankParts((part) =>
    writeLevelTestBankPart({ ...input, part, wait: "soon" }),
  );
}

type Pair = { language: string; targetLanguage: string };

function voicedAudio() {
  return voicedClip({
    ...writtenLevel({ level: "A1", passage: "voice" }).provenance,
    model: "test-voice",
  });
}

function mockAudio() {
  storeBlobUploads();
  vi.mocked(voiceClipWithModel).mockResolvedValue(voicedAudio());

  vi.mocked(generateLanguageAudio).mockResolvedValue({ data: voicedAudio().clip, error: null });
}

/** The first level's passage finds no voice in one run: both models that speak Japanese fail. */
function failFirstLevelOnce() {
  let failures = 2;

  vi.mocked(voiceClipWithModel).mockImplementation(async ({ text }) => {
    if (text.endsWith(` ${TEST_LEVELS[0]}`) && failures > 0) {
      failures -= 1;
      return { reason: "Voice unavailable", status: "unavailable" };
    }

    return voicedAudio();
  });
}

function modernWrittenPart(input: Parameters<typeof writtenPart>[0]) {
  const written = writtenPart(input);
  return { ...written, data: { ...written.data, confirmations: [] } };
}

function mockWriter(passage: string) {
  vi.mocked(generateLevelTestBankPart).mockImplementation(async ({ level, part }) =>
    modernWrittenPart({ level, part, passage }),
  );
}

function pendingWriter() {
  const { promise, resolve } = Promise.withResolvers<string>();

  vi.mocked(generateLevelTestBankPart).mockImplementation(async ({ level, part }) =>
    modernWrittenPart({ level, part, passage: await promise }),
  );

  return { finish: (passage: string) => resolve(passage) };
}

/** What the API's bank workflow runs, one capability per step. */
async function writeLevelTestBank({
  analytics,
  pair,
}: {
  analytics?: { distinctId?: string; goalId?: string };
  pair: Pair;
}) {
  const claim = await claimLevelTestBank(pair);

  if (claim.status !== "claimed") {
    return { status: claim.status };
  }

  try {
    const levels = await Promise.all(
      TEST_LEVELS.map(async (level) => {
        const written = await writeLevelTestBankLevel({ analytics, level, pair });

        const questions = await checkLevelTestBankQuestions({
          pair,
          questions: written.questions,
          wait: "soon",
        });

        return { ...written, questions };
      }),
    );

    return { status: await storeLevelTestBank({ claimId: claim.claimId, levels, pair }) };
  } catch (error) {
    await releaseLevelTestBankClaim({ claimId: claim.claimId, pair });
    throw error;
  }
}

/** A bank as the release before checks stored it: never checked. */
function uncheckedBank(passage: string) {
  const questions = TEST_LEVELS.flatMap((level) =>
    writtenLevel({ level, passage }).data.questions.map((question, index) => ({
      ...question,
      id: `${question.skill}-${level}-${index % 2}`,
    })),
  );

  return { questions, speaking: [] };
}

function freshPair() {
  return {
    language: `x${crypto.randomUUID().slice(0, 8)}`,
    targetLanguage: "ja",
  } satisfies Filter<"languageLevelTests">;
}

async function learnerOfFreshPair() {
  const pair = freshPair();
  const setup = await languageGoalFixture();

  await db.update(tables.goals).set(pair).where(eq(tables.goals.id, setup.goal.id));
  mockSession(setup.user.id);

  return { goalId: setup.goal.id, pair, userId: setup.user.id };
}

async function voicePassage({ language, text }: { language: string; text: string }) {
  const candidate = await voiceClipLikeWorkflow({
    destination: { kind: "speechClip", ownerId: null },
    language,
    text,
  });

  await storeSharedSpeechClip({ candidate, language, text });
}

function voiceBank(pair: Pair) {
  return listLevelTestPassagesToVoice(pair).then((passages) =>
    Promise.allSettled(
      passages.map((text) => voicePassage({ language: pair.targetLanguage, text })),
    ),
  );
}

async function answerReadingQuestions(goalId: string, count = 1) {
  let view = await getLanguageLevelTest(goalId);

  for (let answered = 0; answered < count; answered += 1) {
    if (
      view.status !== "ready" ||
      view.test.status !== "ready" ||
      view.test.next.kind !== "question" ||
      view.test.next.question.skill !== "reading"
    ) {
      throw new Error("Expected a reading question");
    }

    const { attemptId, next } = view.test;

    // oxlint-disable-next-line no-await-in-loop -- Each answer determines the next question.
    const result = await answerLanguageLevelTest({
      goalId,
      input: {
        answerIndex: tapInLevelTest({
          answerIndex: 0,
          attemptId,
          goalId,
          questionId: next.question.id,
        }),
        durationMs: 30_000,
        questionId: next.question.id,
      },
    });

    if (result.status !== "ready") {
      throw new Error("Expected the answer to be accepted");
    }

    view = result;
  }

  return view;
}

async function beginAudioOrThrow(pair: Pair) {
  const owed = await beginLevelTestAudio(pair);

  if (!owed) {
    throw new Error("Expected the bank to owe audio");
  }

  return owed;
}

function findRow(pair: Pair) {
  return db.query.languageLevelTests.findFirst({ where: { ...pair } }).then(foundRow);
}

describe("the level test's question bank", () => {
  beforeEach(() => {
    vi.mocked(generateLevelTestBankPart).mockReset();
  });

  it("is never written by showing the test, which says since when a run has been writing it", async () => {
    const { goalId, pair } = await learnerOfFreshPair();

    await expect(getLanguageLevelTest(goalId)).resolves.toStrictEqual({
      status: "ready",
      test: {
        ...LANGUAGE_LEVEL_TEST_OFFER,
        expectedSeconds: 120,
        showAlphabetNote: true,
        startedAt: null,
        status: "preparing",
      },
    });

    await expect(
      db.$count(tables.languageLevelTests, matching.languageLevelTests(pair)),
    ).resolves.toBe(0);

    const writer = pendingWriter();
    const writing = writeLevelTestBank({ pair });

    await expect
      .poll(() => vi.mocked(generateLevelTestBankPart).mock.calls.length)
      .toBe(BANK_CALLS);

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { startedAt: expect.any(String), status: "preparing" },
    });

    writer.finish("Bank");

    await expect(writing).resolves.toStrictEqual({ status: "written" });

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { next: { kind: "question" }, status: "ready" },
    });

    await expect(findRow(pair)).resolves.toMatchObject({
      checkedAt: expect.any(Date),
      model: "anthropic/claude-fable-5.2",
      promptVersion: "test-prompt",
    });

    expect(generateLevelTestBankPart).toHaveBeenCalledTimes(BANK_CALLS);
  });

  it("isn't started by an answer", async () => {
    const { goalId, pair } = await learnerOfFreshPair();

    await expect(
      answerLanguageLevelTest({ goalId, input: { answerIndex: 0, questionId: "reading-A2-0" } }),
    ).resolves.toStrictEqual({ status: "notReady" });

    await expect(
      db.$count(tables.languageLevelTests, matching.languageLevelTests(pair)),
    ).resolves.toBe(0);
  });

  it("reads a run that went quiet or failed as nothing writing it, so the app starts one", async () => {
    const { goalId, pair } = await learnerOfFreshPair();

    vi.mocked(generateLevelTestBankPart).mockRejectedValue(new Error("Provider down"));

    await expect(writeLevelTestBank({ pair })).rejects.toThrow("Provider down");

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { startedAt: null, status: "preparing" },
    });

    const quiet = pendingWriter();
    void writeLevelTestBank({ pair });

    await expect
      .poll(() => vi.mocked(generateLevelTestBankPart).mock.calls.length)
      .toBe(2 * BANK_CALLS);

    await db
      .update(tables.languageLevelTests)
      .set({ generatedAt: new Date(Date.now() - 3_600_000) })
      .where(matching.languageLevelTests(pair));

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { startedAt: null, status: "preparing" },
    });

    quiet.finish("Late");
  });
});

describe("writing a pair's question bank ahead", () => {
  beforeEach(() => {
    vi.mocked(generateLevelTestBankPart).mockReset();
  });

  it("upgrades a recent legacy bank once while keeping its existing questions readable", async () => {
    const { goalId, pair } = await learnerOfFreshPair();
    const legacy = uncheckedBank("Legacy");

    await db
      .insert(tables.languageLevelTests)
      .values({ ...pair, content: legacy, model: "test", promptVersion: "test", runId: "legacy" });

    await expect(claimLevelTestBank(pair)).resolves.toStrictEqual({ status: "ready" });

    const claims = await Promise.all([
      claimLevelTestBank(pair, true),
      claimLevelTestBank(pair, true),
    ]);

    const claimed = claims.find((claim) => claim.status === "claimed");

    if (claimed?.status !== "claimed") {
      throw new Error("Expected one writer to claim the legacy bank");
    }

    expect(claims.map(({ status }) => status).toSorted()).toStrictEqual(["claimed", "running"]);

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { next: { question: { passage: expect.stringContaining("Legacy") } }, status: "ready" },
    });

    mockWriter("Upgrade");
    const level = await writeLevelTestBankLevel({ level: "C1", pair });

    await expect(
      storeLevelTestBank({ claimId: claimed.claimId, levels: [level], pair }),
    ).resolves.toBe("written");

    const row = await findRow(pair);
    const upgraded = levelTestBankSchema.parse(row.content);

    expect(upgraded.questions.slice(0, legacy.questions.length)).toStrictEqual(legacy.questions);
    await expect(claimLevelTestBank(pair, true)).resolves.toStrictEqual({ status: "ready" });
  });

  it("leaves the pair to the run already writing it", async () => {
    const pair = freshPair();
    const writer = pendingWriter();
    const first = writeLevelTestBank({ pair });

    await expect
      .poll(() => vi.mocked(generateLevelTestBankPart).mock.calls.length)
      .toBe(BANK_CALLS);

    await expect(writeLevelTestBank({ pair })).resolves.toStrictEqual({ status: "running" });

    writer.finish("First");

    await expect(first).resolves.toStrictEqual({ status: "written" });

    await expect(writeLevelTestBank({ pair })).resolves.toStrictEqual({ status: "ready" });
    expect(generateLevelTestBankPart).toHaveBeenCalledTimes(BANK_CALLS);
  });

  it("gives its claim up when the writer fails, so a retry writes it", async () => {
    const pair = freshPair();
    vi.mocked(generateLevelTestBankPart).mockRejectedValue(new Error("Provider down"));

    await expect(writeLevelTestBank({ pair })).rejects.toThrow("Provider down");

    mockWriter("Retry");

    await expect(writeLevelTestBank({ pair })).resolves.toStrictEqual({ status: "written" });
  });

  it("drops a late write when a newer run took its claim over", async () => {
    const pair = freshPair();
    const late = pendingWriter();
    const first = writeLevelTestBank({ pair });

    await expect
      .poll(() => vi.mocked(generateLevelTestBankPart).mock.calls.length)
      .toBe(BANK_CALLS);

    await db
      .update(tables.languageLevelTests)
      .set({ generatedAt: new Date(Date.now() - 3_600_000) })
      .where(matching.languageLevelTests(pair));

    mockWriter("Current");

    await expect(writeLevelTestBank({ pair })).resolves.toStrictEqual({ status: "written" });

    late.finish("Late");

    await expect(first).resolves.toStrictEqual({ status: "lost" });

    const row = await findRow(pair);

    expect(JSON.stringify(row.content)).toContain("Current A1");
    expect(JSON.stringify(row.content)).not.toContain("Late");
  });
});

describe("placement listening audio", () => {
  beforeEach(mockAudio);

  it("prepares listening passages in parallel and reuses them for playback without AI help", async () => {
    const { goalId, pair, userId } = await learnerOfFreshPair();
    const passage = crypto.randomUUID();
    mockWriter(passage);

    await writeLevelTestBank({ pair });
    await voiceBank(pair);

    expect(voiceClipWithModel).toHaveBeenCalledTimes(TEST_LEVELS.length);

    await Promise.all(
      TEST_LEVELS.map((level) =>
        expect(
          db.query.mediaAssets.findFirst({
            where: {
              reuseKey: getSpeechClipKey({
                language: pair.targetLanguage,
                text: `${passage} ${level}`,
              }),
            },
          }),
        ).resolves.toMatchObject({ kind: "audio", ownerId: null, visibility: "public" }),
      ),
    );

    await useGuestOutOfHelp();

    await expect(
      requestSpeechClip({ language: pair.targetLanguage, text: `${passage} A2` }),
    ).resolves.toMatchObject({ status: "ready" });

    expect(generateLanguageAudio).not.toHaveBeenCalled();

    await expect(listLevelTestPassagesToVoice(pair)).resolves.toStrictEqual([]);

    mockSession(userId);

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { status: "ready" },
    });
  });

  it("lets the learner start and answer while audio is still being generated", async () => {
    const { goalId, pair } = await learnerOfFreshPair();
    const audio = Promise.withResolvers<Awaited<ReturnType<typeof voiceClipWithModel>>>();
    const voiced = voicedAudio();
    vi.mocked(voiceClipWithModel).mockClear().mockReturnValueOnce(audio.promise);
    mockWriter(crypto.randomUUID());
    await writeLevelTestBank({ pair });
    const writing = voiceBank(pair);

    await expect.poll(() => vi.mocked(voiceClipWithModel).mock.calls.length).toBeGreaterThan(0);

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { status: "ready" },
    });

    await expect(
      answerLanguageLevelTest({ goalId, input: { answerIndex: 0, questionId: "reading-A2-0" } }),
    ).resolves.toMatchObject({ status: "ready" });

    audio.resolve(voiced);
    await writing;
  });

  it("says a listening question's audio is still being made, then gives the clip once it's voiced", async () => {
    const { goalId, pair } = await learnerOfFreshPair();
    const passage = crypto.randomUUID().repeat(21);
    mockWriter(passage);
    await writeLevelTestBank({ pair });

    await db
      .update(tables.languageLevelTests)
      .set({ generatedAt: new Date(Date.now() - 3_600_000) })
      .where(matching.languageLevelTests(pair));

    await expect(answerReadingQuestions(goalId, 4)).resolves.toMatchObject({
      test: { next: { question: { audio: null, audioPending: true, skill: "listening" } } },
    });

    await voiceBank(pair);

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: {
        next: {
          question: {
            audio: { url: expect.stringContaining("blob.test") },
            audioPending: false,
            skill: "listening",
          },
        },
      },
    });
  });

  it("never spends help on a bank passage requested by an older client, even after the last try", async () => {
    const { goalId, pair } = await learnerOfFreshPair();
    const passage = crypto.randomUUID();
    mockWriter(passage);
    await writeLevelTestBank({ pair });
    const request = { language: pair.targetLanguage, text: `${passage}   A2` };

    await expect(requestSpeechClip(request)).resolves.toMatchObject({ status: "invalid" });

    await db
      .update(tables.languageLevelTests)
      .set({ audioFailures: 3 })
      .where(matching.languageLevelTests(pair));

    await expect(answerReadingQuestions(goalId, 4)).resolves.toMatchObject({
      test: { next: { kind: "done" } },
    });

    await expect(requestSpeechClip(request)).resolves.toMatchObject({ status: "invalid" });
    expect(generateLanguageAudio).not.toHaveBeenCalled();
  });

  it("keeps a confirmation in the bank when an older client sends its other script", async () => {
    const pair = {
      language: freshPair().language,
      targetLanguage: "sr",
    } satisfies Filter<"languageLevelTests">;

    const suffix = crypto.randomUUID();

    const confirmation = {
      answerIndices: [0, 1],
      id: "check",
      level: "A2",
      options: ["1", "2", "3", "4", "5", "6"],
      passage: `Послушај поруку ${suffix}`,
      question: "Which two?",
      skill: "listening",
    };

    await db
      .insert(tables.languageLevelTests)
      .values({
        ...pair,
        content: { ...uncheckedBank(suffix), confirmations: [confirmation] },
        model: "test",
        promptVersion: "test",
        runId: suffix,
      });

    const { user } = await languageGoalFixture();
    mockSession(user.id);

    await expect(
      requestSpeechClip({ language: pair.targetLanguage, text: `Poslušaj poruku ${suffix}` }),
    ).resolves.toMatchObject({ status: "invalid" });

    expect(generateLanguageAudio).not.toHaveBeenCalled();
  });

  it("waits during a voicing run, never between the run and tomorrow's retry", async () => {
    const { goalId, pair } = await learnerOfFreshPair();
    mockWriter(crypto.randomUUID());
    await writeLevelTestBank({ pair });
    const first = await beginAudioOrThrow(pair);
    await answerReadingQuestions(goalId, 4);

    await settleLevelTestAudio({ countFailure: false, owed: first, pair });

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { next: { question: { audio: null, audioPending: false } } },
    });

    const retry = await beginAudioOrThrow(pair);

    expect(retry.audioFailures).toBe(0);

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { next: { question: { audio: null, audioPending: true } } },
    });

    await settleLevelTestAudio({ owed: retry, pair });

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { next: { question: { audio: null, audioPending: false } } },
    });

    await expect(listOwedLevelTestAudio()).resolves.toContainEqual(pair);
  });

  it("skips listening questions whose recording isn't coming once the learner answers", async () => {
    const { goalId, pair } = await learnerOfFreshPair();
    const passage = crypto.randomUUID();
    mockWriter(passage);
    await writeLevelTestBank({ pair });
    const run = await beginAudioOrThrow(pair);
    const waiting = await answerReadingQuestions(goalId, 4);

    if (
      waiting.status !== "ready" ||
      waiting.test.status !== "ready" ||
      waiting.test.next.kind !== "question"
    ) {
      throw new Error("Expected a listening question");
    }

    const { id, level } = waiting.test.next.question;
    const silent = `${passage} ${level}`;
    const others = await listLevelTestPassagesToVoice(pair);

    await Promise.all(
      others
        .filter((text) => text !== silent)
        .map((text) => voicePassage({ language: pair.targetLanguage, text })),
    );

    await settleLevelTestAudio({ owed: run, pair });

    const skipped = await answerLanguageLevelTest({
      goalId,
      input: { answerIndex: null, questionId: id, skipped: true },
    });

    const next =
      skipped.status === "ready" && skipped.test.status === "ready" ? skipped.test.next : null;

    expect(next).toMatchObject({
      question: { audio: { url: expect.stringContaining("blob.test") }, skill: "listening" },
    });

    expect(next).not.toMatchObject({ question: { level } });
  });

  it("still measures listening when some recordings never came, asking playable ones in their place", async () => {
    const { goalId, pair } = await learnerOfFreshPair();
    const passage = crypto.randomUUID();
    mockWriter(passage);
    await writeLevelTestBank({ pair });
    const run = await beginAudioOrThrow(pair);
    const silent = `${passage} ${TEST_LEVELS[1]}`;
    const passages = await listLevelTestPassagesToVoice(pair);

    await Promise.all(
      passages
        .filter((text) => text !== silent)
        .map((text) => voicePassage({ language: pair.targetLanguage, text })),
    );

    await settleLevelTestAudio({ owed: run, pair });

    let view: Awaited<ReturnType<typeof answerLanguageLevelTest>> = await answerReadingQuestions(
      goalId,
      4,
    );

    for (let listened = 0; listened < 4; listened += 1) {
      if (
        view.status !== "ready" ||
        view.test.status !== "ready" ||
        view.test.next.kind !== "question"
      ) {
        throw new Error("Expected a listening question");
      }

      const { attemptId, next } = view.test;

      expect(next.question).toMatchObject({
        audio: { url: expect.any(String) },
        skill: "listening",
      });

      // oxlint-disable-next-line no-await-in-loop -- Each answer determines the next question.
      view = await answerLanguageLevelTest({
        goalId,
        input: {
          answerIndex: tapInLevelTest({
            answerIndex: 0,
            attemptId,
            goalId,
            questionId: next.question.id,
          }),
          durationMs: 30_000,
          questionId: next.question.id,
        },
      });
    }

    expect(view).toMatchObject({
      test: {
        answered: 8,
        levels: expect.arrayContaining([expect.objectContaining({ skill: "listening" })]),
      },
    });
  });

  it("keeps the test usable if a clip fails and retries only the missing audio", async () => {
    const { goalId, pair } = await learnerOfFreshPair();
    mockWriter(crypto.randomUUID());

    failFirstLevelOnce();

    await writeLevelTestBank({ pair });
    const voiced = await voiceBank(pair);

    expect(voiced.filter((clip) => clip.status === "rejected")).toStrictEqual([
      { reason: new Error("Voice unavailable"), status: "rejected" },
    ]);

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { status: "ready" },
    });

    const failedRow = await findRow(pair);
    const questions = failedRow.content;

    await expect(listLevelTestPassagesToVoice(pair)).resolves.toHaveLength(1);

    await voiceBank(pair);
    const retriedRow = await findRow(pair);

    expect(retriedRow.content).toStrictEqual(questions);
    expect(generateLevelTestBankPart).toHaveBeenCalledTimes(BANK_CALLS);
    expect(voiceClipWithModel).toHaveBeenCalledTimes(TEST_LEVELS.length + 2);
  });

  it("owes a bank's audio until every passage has a clip, and stops after three failed runs", async () => {
    const pair = freshPair();
    mockWriter(crypto.randomUUID());

    failFirstLevelOnce();

    await writeLevelTestBank({ pair });
    const firstRun = await beginAudioOrThrow(pair);

    expect(firstRun.audioFailures).toBe(0);

    await voiceBank(pair);
    await settleLevelTestAudio({ owed: firstRun, pair });
    await settleLevelTestAudio({ owed: firstRun, pair });
    const secondRun = await beginAudioOrThrow(pair);

    expect(secondRun.audioFailures).toBe(1);
    await expect(listOwedLevelTestAudio()).resolves.toContainEqual(pair);

    await voiceBank(pair);
    await settleLevelTestAudio({ owed: secondRun, pair });

    await expect(beginLevelTestAudio(pair)).resolves.toBeNull();
    await expect(listOwedLevelTestAudio()).resolves.not.toContainEqual(pair);

    const failing = freshPair();
    mockWriter(crypto.randomUUID());
    await writeLevelTestBank({ pair: failing });

    for (const run of [1, 2, 3]) {
      // oxlint-disable-next-line no-await-in-loop -- Each run counts on from the last.
      const owed = await beginAudioOrThrow(failing);

      expect(owed.audioFailures).toBe(run - 1);

      // oxlint-disable-next-line no-await-in-loop -- Each run counts on from the last.
      await settleLevelTestAudio({ owed, pair: failing });
    }

    await expect(beginLevelTestAudio(failing)).resolves.toBeNull();
    await expect(listOwedLevelTestAudio()).resolves.not.toContainEqual(failing);
  });

  it("keeps passages a later write added owed when an older run settles", async () => {
    const pair = freshPair();
    mockWriter(crypto.randomUUID());
    await writeLevelTestBank({ pair });
    await voiceBank(pair);
    const olderRun = await beginAudioOrThrow(pair);

    await db
      .update(tables.languageLevelTests)
      .set({ audioFailures: 0, audioOwedAt: new Date(olderRun.audioOwedAt.getTime() + 1) })
      .where(matching.languageLevelTests({ ...pair }));

    await settleLevelTestAudio({ owed: olderRun, pair });

    await expect(beginLevelTestAudio(pair)).resolves.not.toBeNull();
  });

  it("prepares an existing text bank without rewriting it, including long advanced passages", async () => {
    const { goalId, pair } = await learnerOfFreshPair();
    const written = uncheckedBank(`Un messaggio lungo ${crypto.randomUUID()} `.repeat(20));

    const content = {
      ...written,
      questions: written.questions.map((question, index) => ({ ...question, id: `q${index}` })),
    };

    await db
      .insert(tables.languageLevelTests)
      .values({ ...pair, content, model: "test", promptVersion: "test", runId: "old-bank" });

    await expect(prepareLanguageLevelTest(goalId)).resolves.toMatchObject({ status: "ready" });

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { status: "ready" },
    });

    expect(voiceClipWithModel).not.toHaveBeenCalled();

    await voiceBank(pair);

    expect(generateLevelTestBankPart).not.toHaveBeenCalled();

    const preparedRow = await findRow(pair);

    expect(preparedRow.content).toStrictEqual(content);
    await expect(prepareLanguageLevelTest(goalId)).resolves.toMatchObject({ status: "ready" });

    await expect(
      requestSpeechClip({
        language: pair.targetLanguage,
        text: content.questions[0]?.passage ?? "",
      }),
    ).resolves.toMatchObject({ status: "ready" });

    expect(voiceClipWithModel).toHaveBeenCalledTimes(TEST_LEVELS.length);
    expect(generateLanguageAudio).not.toHaveBeenCalled();
  });

  it("keeps languages without a voice available as text", async () => {
    const pair = { ...freshPair(), targetLanguage: "xx" } satisfies Filter<"languageLevelTests">;
    mockWriter(crypto.randomUUID());

    await expect(writeLevelTestBank({ pair })).resolves.toStrictEqual({ status: "written" });
    await expect(writeLevelTestBank({ pair })).resolves.toStrictEqual({ status: "ready" });
    await expect(listLevelTestPassagesToVoice(pair)).resolves.toStrictEqual([]);
  });
});

describe("checking a bank's questions", () => {
  beforeEach(() => {
    vi.mocked(generateLevelTestBankPart).mockReset();
  });

  it("stores only the questions that pass, each keeping an id by its skill and level", async () => {
    const pair = freshPair();
    mockWriter("Checked");

    vi.mocked(checkLevelTestQuestions).mockImplementation(async (params) => {
      const result = await checkLikeTheKeys(params);
      const [first, ...rest] = result.data.checks;

      return params.questions[0]?.passage === "Checked B2" && first
        ? { ...result, data: { checks: [{ ...first, literal: true }, ...rest] } }
        : result;
    });

    await expect(writeLevelTestBank({ pair })).resolves.toStrictEqual({ status: "written" });

    const row = await findRow(pair);
    const ids = levelTestBankSchema.parse(row.content).questions.map((question) => question.id);

    expect(ids).toHaveLength(4 * TEST_LEVELS.length - 1);
    expect(ids.filter((id) => id.startsWith("reading-B2"))).toStrictEqual(["reading-B2-0"]);

    expect(vi.mocked(checkLevelTestQuestions).mock.calls.map(([input]) => input)).toContainEqual(
      expect.objectContaining({
        learnerLanguage: pair.language,
        targetLanguage: pair.targetLanguage,
      }),
    );

    await expect(listOwedLevelTestBankChecks()).resolves.not.toContainEqual(pair);
  });

  it("checks a bank stored before questions were checked once, and the test asks another question in place of a removed one", async () => {
    const { goalId, pair } = await learnerOfFreshPair();
    const content = uncheckedBank(crypto.randomUUID());

    await db
      .insert(tables.languageLevelTests)
      .values({ ...pair, content, model: "test", promptVersion: "test", runId: "old-bank" });

    const answered = await answerReadingQuestions(goalId);
    const firstId = content.questions.find((question) => question.passage.endsWith("A2"))?.id;

    expect(answered).toMatchObject({ status: "ready" });

    await expect(listOwedLevelTestBankChecks()).resolves.toContainEqual(pair);

    const questions = await claimLevelTestBankCheck(pair);

    await expect(claimLevelTestBankCheck(pair)).resolves.toBeNull();
    await expect(listOwedLevelTestBankChecks()).resolves.not.toContainEqual(pair);

    const keptIds = (questions ?? []).flatMap((question) =>
      question.id === firstId ? [] : [question.id],
    );

    await expect(keepCheckedLevelTestQuestions({ keptIds, pair })).resolves.toStrictEqual({
      removed: 1,
    });

    await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
      test: { next: { kind: "question" }, status: "ready" },
    });

    const row = await findRow(pair);
    const stored = levelTestBankSchema.parse(row.content).questions.map((question) => question.id);

    expect(stored).toStrictEqual(keptIds);

    await expect(finishLanguageLevelTest(goalId)).resolves.toMatchObject({ status: "ready" });

    await expect(
      db.query.learningEvents.findFirst({ where: { goalId, lessonKind: "levelTest" } }),
    ).resolves.toMatchObject({ correctAnswers: 0, incorrectAnswers: 0, seconds: 30 });
  });

  it.each([
    { saved: "its scores" },
    { saved: "only its labels, as tests finished before scores were saved" },
  ])(
    "keeps the levels and placement of a test that saved $saved when the check later removes an answered question",
    async ({ saved }) => {
      const { goalId, pair } = await learnerOfFreshPair();
      const content = uncheckedBank(crypto.randomUUID());

      await db
        .insert(tables.languageLevelTests)
        .values({ ...pair, content, model: "test", promptVersion: "test", runId: "old-bank" });

      await answerReadingQuestions(goalId);
      const finished = await finishLanguageLevelTest(goalId);

      if (saved !== "its scores") {
        await db.execute(sql`
        UPDATE goals SET details = details #- '{levelTest,scores}' WHERE id = ${goalId}::uuid
      `);
      }

      const placedGoal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
      const firstId = content.questions.find((question) => question.passage.endsWith("A2"))?.id;
      const questions = await claimLevelTestBankCheck(pair);

      const keptIds = (questions ?? []).flatMap((question) =>
        question.id === firstId ? [] : [question.id],
      );

      await keepCheckedLevelTestQuestions({ keptIds, pair });

      await expect(finishLanguageLevelTest(goalId)).resolves.toStrictEqual(finished);

      await expect(
        db.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
      ).resolves.toMatchObject({ details: placedGoal.details });

      await expect(getLanguageLevelTest(goalId)).resolves.toMatchObject({
        test: {
          levels: finished.status === "ready" ? finished.levels : [],
          next: { kind: "done" },
        },
      });
    },
  );

  it("moves a learner on when the check removes the question on their screen", async () => {
    const { goalId, pair } = await learnerOfFreshPair();

    await db
      .insert(tables.languageLevelTests)
      .values({
        ...pair,
        content: uncheckedBank(crypto.randomUUID()),
        model: "test",
        promptVersion: "test",
        runId: "old-bank",
      });

    const shown = await getLanguageLevelTest(goalId);

    const shownId =
      shown.status === "ready" &&
      shown.test.status === "ready" &&
      shown.test.next.kind === "question"
        ? shown.test.next.question.id
        : "";

    const questions = await claimLevelTestBankCheck(pair);

    const keptIds = (questions ?? []).flatMap((question) =>
      question.id === shownId ? [] : [question.id],
    );

    await keepCheckedLevelTestQuestions({ keptIds, pair });

    const answered = await answerLanguageLevelTest({
      goalId,
      input: { answerIndex: 0, questionId: shownId },
    });

    expect(answered).toMatchObject({
      status: "ready",
      test: { answered: 0, next: { kind: "question" }, status: "ready" },
    });

    expect(
      answered.status === "ready" &&
        answered.test.status === "ready" &&
        answered.test.next.kind === "question" &&
        answered.test.next.question.id,
    ).not.toBe(shownId);
  });

  it("leaves a stored bank as it was when every question fails, since the check misfired", async () => {
    const pair = freshPair();
    const content = uncheckedBank(crypto.randomUUID());

    await db
      .insert(tables.languageLevelTests)
      .values({ ...pair, content, model: "test", promptVersion: "test", runId: "old-bank" });

    await expect(claimLevelTestBankCheck(pair)).resolves.toHaveLength(4 * TEST_LEVELS.length);

    await expect(keepCheckedLevelTestQuestions({ keptIds: [], pair })).resolves.toStrictEqual({
      removed: 0,
    });

    await expect(findRow(pair)).resolves.toMatchObject({ content, model: "test" });
  });
});
