import { put } from "@vercel/blob";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { writtenLevel, writtenPart } from "@zoonk/ai/tasks/language/_test-utils/level-test-bank";
import { checkLevelTestQuestions } from "@zoonk/ai/tasks/language/check-level-test-questions";
import { generateLevelTestBankPart } from "@zoonk/ai/tasks/language/level-test-bank";
import { LEVEL_TEST_LEVELS } from "@zoonk/ai/tasks/language/level-test-levels";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sleep } from "workflow";
import { StreamedRunFailureError } from "../_shared/streamed-run-failure";
import { getStreamedEvents } from "../_test-utils/parse-stream-events";
import { getStartMock } from "../_test-utils/start-mock";
import { levelTestAudioWorkflow } from "./level-test-audio-workflow";
import { levelTestBankWorkflow } from "./level-test-bank-workflow";

const TEST_LEVELS = LEVEL_TEST_LEVELS;

function mockWriter(passage: string) {
  vi.mocked(generateLevelTestBankPart).mockImplementation(async ({ level, part }) =>
    writtenPart({ level, part, passage }),
  );
}

function voicedAudio(): Awaited<ReturnType<typeof voiceClipWithModel>> {
  return {
    clip: {
      audio: new Uint8Array([1, 2, 3]),
      durationMs: 2400,
      format: "mp3",
      provenance: writtenLevel({ level: "A1", passage: "voice" }).provenance,
    },
    status: "voiced",
  };
}

function freshPair() {
  return { language: `x${crypto.randomUUID().slice(0, 8)}`, targetLanguage: "ja" };
}

function streamedSteps() {
  return getStreamedEvents().map((event) => `${String(event.step)}:${String(event.status)}`);
}

describe(levelTestBankWorkflow, () => {
  beforeEach(() => {
    vi.mocked(generateLevelTestBankPart).mockReset();

    vi.mocked(voiceClipWithModel).mockResolvedValue(voicedAudio());

    vi.mocked(put).mockImplementation(async (pathname) => ({
      contentDisposition: "inline",
      contentType: "audio/mpeg",
      downloadUrl: `https://blob.test/${pathname}`,
      etag: "",
      pathname,
      url: `https://blob.test/${pathname}`,
    }));
  });

  it("writes the pair's questions once, saying so on its stream", async () => {
    const pair = freshPair();
    mockWriter("Bank");

    await expect(
      levelTestBankWorkflow({
        analytics: { distinctId: "learner-id", goalId: "goal-id", holdId: "hold-id" },
        pair,
        wait: "learner",
      }),
    ).resolves.toStrictEqual({ status: "written" });

    const writes = vi.mocked(generateLevelTestBankPart).mock.calls.map(([input]) => input);

    expect(
      writes.filter((input) => input.part === "confirmations").map((input) => input.level),
    ).toStrictEqual([...TEST_LEVELS]);

    expect(
      writes.every(
        ({ analytics, learnerLanguage, serviceTier, targetLanguage }) =>
          serviceTier === "priority" &&
          analytics?.distinctId === "learner-id" &&
          analytics.goalId === "goal-id" &&
          analytics.holdId === "hold-id" &&
          learnerLanguage === pair.language &&
          targetLanguage === "ja",
      ),
    ).toBe(true);

    expect(
      vi
        .mocked(checkLevelTestQuestions)
        .mock.calls.every(([input]) => input.analytics?.holdId === "hold-id"),
    ).toBe(true);

    expect(
      vi
        .mocked(checkLevelTestQuestions)
        .mock.calls.map(([input]) => new Set(input.questions.map((question) => question.passage))),
    ).toStrictEqual(TEST_LEVELS.map((level) => new Set([`Bank ${level}`])));

    expect(streamedSteps()).toStrictEqual([
      "writeLevelTestBank:started",
      "levelTestBankReady:completed",
    ]);

    await expect(levelTestBankWorkflow({ pair })).resolves.toStrictEqual({ status: "ready" });
    expect(generateLevelTestBankPart).toHaveBeenCalledTimes(7 * TEST_LEVELS.length);
  });

  it("announces the test is ready and leaves its listening clips to the bank's audio run", async () => {
    const pair = freshPair();
    mockWriter(crypto.randomUUID());

    await expect(levelTestBankWorkflow({ pair })).resolves.toStrictEqual({ status: "written" });

    expect(streamedSteps()).toStrictEqual([
      "writeLevelTestBank:started",
      "levelTestBankReady:completed",
    ]);

    expect(
      getStartMock().mock.calls.filter(([workflow]) => workflow === levelTestAudioWorkflow),
    ).toStrictEqual([
      [
        levelTestAudioWorkflow,
        [{ analytics: undefined, pair }],
        { hook: { token: `level-test-audio:${pair.language}:${pair.targetLanguage}` } },
      ],
    ]);

    expect(voiceClipWithModel).not.toHaveBeenCalled();
  });

  it("waits for another writer's questions instead of writing them twice", async () => {
    const pair = freshPair();

    await db
      .insert(tables.languageLevelTests)
      .values({
        ...pair,
        content: {},
        generatedAt: new Date(),
        model: "",
        promptVersion: "",
        runId: "other",
      });

    vi.mocked(sleep).mockImplementationOnce(async () => {
      const levels = TEST_LEVELS.map((level) => writtenLevel({ level, passage: "Other" }));

      await db
        .update(tables.languageLevelTests)
        .set({
          content: {
            questions: levels
              .flatMap(({ data }) => data.questions)
              .map((question, index) => ({ ...question, id: `q${index}` })),
            speaking: [],
          },
          model: "anthropic/claude-fable-5.2",
        })
        .where(matching.languageLevelTests(pair));
    });

    await expect(levelTestBankWorkflow({ pair })).resolves.toStrictEqual({ status: "ready" });

    expect(generateLevelTestBankPart).not.toHaveBeenCalled();
    expect(streamedSteps().at(-1)).toBe("levelTestBankReady:completed");
  });

  it("fails, on its stream and as a run, when another writer never finishes the questions", async () => {
    const pair = freshPair();

    await db
      .insert(tables.languageLevelTests)
      .values({
        ...pair,
        content: {},
        generatedAt: new Date(),
        model: "",
        promptVersion: "",
        runId: "other",
      });

    await expect(levelTestBankWorkflow({ pair })).rejects.toThrow(StreamedRunFailureError);

    expect(generateLevelTestBankPart).not.toHaveBeenCalled();
    expect(streamedSteps()).toStrictEqual(["writeLevelTestBank:started", "workflowError:error"]);
  });

  it("reports a writer that failed, giving the pair's claim up so the level test can start it again", async () => {
    const pair = freshPair();
    vi.mocked(generateLevelTestBankPart).mockRejectedValue(new Error("Provider down"));

    await expect(levelTestBankWorkflow({ pair })).rejects.toThrow("Provider down");

    expect(getStreamedEvents().at(-1)).toMatchObject({
      reason: "aiGenerationFailed",
      status: "error",
      step: "workflowError",
    });

    const row = foundRow(await db.query.languageLevelTests.findFirst({ where: { ...pair } }));

    expect(row.generatedAt.getTime()).toBe(0);
  });
});
