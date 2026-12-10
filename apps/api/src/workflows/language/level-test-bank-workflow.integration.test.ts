import { waitForSleep } from "@workflow/vitest";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { writtenLevel, writtenPart } from "@zoonk/ai/tasks/language/_test-utils/level-test-bank";
import { generateLevelTestBankPart } from "@zoonk/ai/tasks/language/level-test-bank";
import { LEVEL_TEST_BANK_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { prisma } from "@zoonk/db";
import { type FailureReport, registerFailureReporter } from "@zoonk/utils/logger";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { FatalError } from "workflow";
import { type Run, getRun, start } from "workflow/api";
import { registerFailedRunReports } from "../_shared/report-failed-runs";
import { startOnce } from "../_shared/run-token";
import { readStreamToEnd } from "../_test-utils/read-run-stream";
import { serveStoredFiles } from "../_test-utils/stored-files";
import { getLevelTestBankToken, levelTestBankWorkflow } from "./level-test-bank-workflow";

vi.mock("@zoonk/ai/tasks/audio/voice-clip-with-model", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  voiceClipWithModel: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/language/check-level-test-questions", async (importOriginal) => {
  const { checkLikeTheKeys } = await import("@zoonk/ai/tasks/language/_test-utils/level-test-bank");
  return { ...(await importOriginal<object>()), checkLevelTestQuestions: vi.fn(checkLikeTheKeys) };
});

vi.mock("@zoonk/ai/tasks/language/level-test-bank", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateLevelTestBankPart: vi.fn(),
}));

// Steps upload to Vercel Blob, which has no store in tests.
vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  put: vi.fn(async (pathname: string) => ({ pathname, url: `https://blob.test/${pathname}` })),
}));

function mockWriter(passage: string) {
  vi.mocked(generateLevelTestBankPart).mockImplementation(async ({ level, part }) =>
    writtenPart({ level, part, passage }),
  );
}

function voiced(): Awaited<ReturnType<typeof voiceClipWithModel>> {
  return {
    clip: {
      audio: new Uint8Array([1, 2, 3]),
      durationMs: 2400,
      format: "mp3",
      provenance: writtenLevel({ level: "A1", passage: "voice" }).provenance,
    },
    status: "voiced" as const,
  };
}

function uniquePair() {
  return { language: `x${crypto.randomUUID().slice(0, 8)}`, targetLanguage: "ja" };
}

/** The bank's audio run, which the bank's run starts and doesn't wait for, has settled. */
function audioSettled(pair: ReturnType<typeof uniquePair>, audioFailures: number) {
  return expect
    .poll(
      async () => {
        const bank = await prisma.languageLevelTest.findUniqueOrThrow({
          where: { languagePair: pair },
        });

        return audioFailures === 0 ? bank.audioOwedAt : bank.audioFailures;
      },
      { timeout: 20_000 },
    )
    .toBe(audioFailures === 0 ? null : audioFailures);
}

function recordReports(): FailureReport[] {
  const sent: FailureReport[] = [];

  vi.stubEnv("NODE_ENV", "production");
  vi.spyOn(console, "error").mockImplementation(() => {});
  registerFailureReporter((report) => sent.push(report));
  registerFailedRunReports();

  onTestFinished(() => {
    vi.unstubAllEnvs();
    globalThis.zoonkFailureReporter = undefined;
    globalThis.zoonkFailedRunReports?.();
    globalThis.zoonkFailedRunReports = undefined;
  });

  return sent;
}

/** Wakes each poll's sleep at once, so a run that waits out its polls ends within the test. */
async function wakeUntilEnded(run: Run<unknown>): Promise<void> {
  const ended = run.returnValue.then(
    () => null,
    () => null,
  );

  const sleepId = await Promise.race([
    waitForSleep(run, { timeout: 2000 }).catch(() => null),
    ended,
  ]);

  if (sleepId === null) {
    return;
  }

  await run.wakeUp({ correlationIds: [sleepId] });
  return wakeUntilEnded(run);
}

describe(levelTestBankWorkflow, () => {
  beforeEach(() => {
    serveStoredFiles();
  });

  it("retries only the failed writing call and ends the stream once the bank is ready", async () => {
    const passage = crypto.randomUUID();
    const attempts = new Map<string, number>();

    vi.mocked(generateLevelTestBankPart).mockImplementation(async ({ level, part }) => {
      const key =
        part === "confirmations"
          ? `${level}-confirmations`
          : [level, part.skill, part.offset].join("-");

      const attempt = (attempts.get(key) ?? 0) + 1;
      attempts.set(key, attempt);

      if (key === "B2-listening-4" && attempt === 1) {
        throw new Error("Provider temporarily unavailable");
      }

      return writtenPart({ level, part, passage });
    });

    vi.mocked(voiceClipWithModel).mockResolvedValue(voiced());

    const pair = uniquePair();
    const run = await start(levelTestBankWorkflow, [{ pair }]);

    await expect(run.returnValue).resolves.toStrictEqual({ status: "written" });

    await audioSettled(pair, 0);

    expect(attempts.size).toBe(42);
    expect([...attempts].filter(([, count]) => count !== 1)).toStrictEqual([["B2-listening-4", 2]]);

    await expect(readStreamToEnd(run)).resolves.toStrictEqual(
      expect.stringContaining(`"step":"${LEVEL_TEST_BANK_READY_STEP}"`),
    );
  });

  it("ends the run's stream when the bank can't be written", async () => {
    vi.mocked(generateLevelTestBankPart).mockRejectedValue(new FatalError("No model answered"));

    const run = await start(levelTestBankWorkflow, [{ pair: uniquePair() }]);

    await expect(run.returnValue).rejects.toThrow("No model answered");

    await expect(readStreamToEnd(run)).resolves.toStrictEqual(
      expect.stringContaining(`"step":"${WORKFLOW_ERROR_STEP}"`),
    );
  });

  it("tries a failed clip once with each other voice, never paying a voice twice, and counts the bank's audio run as failed when one never voices", async () => {
    const passage = crypto.randomUUID();
    const pair = { language: `x${passage.slice(0, 8)}`, targetLanguage: "ja" };
    const flaky = `${passage} A2`;
    const broken = `${passage} B1`;
    const failed = { reason: "Voice unavailable", status: "rejected" as const };
    const tries = new Map<string, number>();

    mockWriter(passage);

    vi.mocked(voiceClipWithModel).mockImplementation(async ({ text }) => {
      const attempt = (tries.get(text) ?? 0) + 1;
      tries.set(text, attempt);

      return text === broken || (text === flaky && attempt === 1) ? failed : voiced();
    });

    const run = await start(levelTestBankWorkflow, [{ pair }]);

    await expect(run.returnValue).resolves.toStrictEqual({ status: "written" });

    await audioSettled(pair, 1);

    expect(generateLevelTestBankPart).toHaveBeenCalledTimes(42);

    expect(Object.fromEntries(tries)).toStrictEqual({
      [`${passage} A1`]: 1,
      [`${passage} A2`]: 2,
      [`${passage} B1`]: 2,
      [`${passage} B2`]: 1,
      [`${passage} C1`]: 1,
      [`${passage} C2`]: 1,
    });

    const clips = await prisma.mediaAsset.findMany({
      orderBy: { prompt: "asc" },
      select: { prompt: true },
      where: { prompt: { startsWith: passage } },
    });

    expect(clips.map((clip) => clip.prompt)).toStrictEqual([
      `${passage} A1`,
      `${passage} A2`,
      `${passage} B2`,
      `${passage} C1`,
      `${passage} C2`,
    ]);
  });

  it("joins a second start, then reports once when another writer never finishes the questions", async () => {
    const pair = uniquePair();
    const sent = recordReports();

    await prisma.languageLevelTest.create({
      data: {
        ...pair,
        content: {},
        generatedAt: new Date(),
        model: "",
        promptVersion: "",
        runId: "other",
      },
    });

    const token = getLevelTestBankToken(pair);
    const runId = await startOnce(levelTestBankWorkflow, [{ pair }], token);

    await expect(startOnce(levelTestBankWorkflow, [{ pair }], token)).resolves.toBe(runId);
    expect(sent).toStrictEqual([]);

    const run = getRun(runId);
    await wakeUntilEnded(run);

    await expect(run.returnValue).rejects.toThrow("Another writer never finished the questions");

    await expect.poll(() => sent.length).toBe(1);

    expect(sent).toMatchObject([
      {
        error: expect.objectContaining({ name: "StreamedRunFailureError" }),
        key: "levelTestBankWorkflow",
        operation: "Workflow run failed",
        tags: { "workflow.run_id": runId },
      },
    ]);

    expect(generateLevelTestBankPart).not.toHaveBeenCalled();
  });
});
