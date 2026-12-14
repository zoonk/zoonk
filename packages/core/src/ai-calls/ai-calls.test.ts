import { type AiGeneration } from "@zoonk/ai/provenance/ai-generation-sink";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, describe, expect, it } from "vitest";
import { registerServerSinks } from "../server-sinks";
import { logAiCall } from "./ai-call-log";
import { failAbandonedCalls } from "./fail-abandoned-calls";
import { toAiCallRow, writeAiCalls } from "./write-ai-calls";

const FLUSH_WAIT_MS = 3000;
const POLL_MS = 100;

function generation(attrs: Partial<AiGeneration> = {}): AiGeneration {
  return {
    provenance: {
      costUsd: 0.0042,
      credential: "byok",
      gatewayCostUsd: 0.0041,
      generatedAt: "2026-10-06T12:00:00.000Z",
      latencyMs: 1800,
      model: "openai/gpt-6-sol",
      promptVersion: "prompt-1",
      provider: "openai",
      requestedModel: "openai/gpt-6-sol",
      runId: crypto.randomUUID(),
      serviceTier: "flex",
      usage: {
        cacheReadTokens: 600,
        cacheWriteTokens: 100,
        inputTokens: 1000,
        outputTokens: 300,
        reasoningTokens: 120,
        totalTokens: 1300,
      },
    },
    task: "course-outline",
    ...attrs,
  };
}

function findRun(runId: string) {
  return prisma.aiCall.findFirst({ where: { runId } });
}

async function waitForRun(
  runId: string,
  waited = 0,
): Promise<NonNullable<Awaited<ReturnType<typeof findRun>>>> {
  const row = await findRun(runId);

  if (row || waited >= FLUSH_WAIT_MS) {
    if (!row) {
      throw new Error(`AI call ${runId} was never saved.`);
    }

    return row;
  }

  await new Promise((resolve) => {
    setTimeout(resolve, POLL_MS);
  });

  return waitForRun(runId, waited + POLL_MS);
}

const pending = (call: AiGeneration): AiGeneration => ({
  ...call,
  pending: true,
  provenance: { ...call.provenance, costUsd: undefined, gatewayCostUsd: undefined, usage: {} },
});

describe(writeAiCalls, () => {
  it("counts a killed attempt once and keeps its successful retry separate from legacy and live calls", async () => {
    const learner = await userFixture();
    const goal = await goalFixture({ userId: learner.id });
    const context = { contentScope: "personal", distinctId: learner.id, goalId: goal.id } as const;
    const killed = generation({ context });
    const retry = generation({ context });
    const legacy = generation();
    const live = generation();

    await Promise.all([
      logAiCall(pending(killed)),
      writeAiCalls([
        { ...toAiCallRow(pending(live)), createdAt: new Date() },
        { ...toAiCallRow(legacy), failed: null },
        toAiCallRow(pending(retry)),
      ]),
    ]);

    await writeAiCalls([toAiCallRow(retry)]);
    await failAbandonedCalls();
    await failAbandonedCalls();

    const rows = await prisma.aiCall.findMany({ where: { userId: learner.id } });

    expect(rows).toHaveLength(2);

    expect(rows).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          contentScope: "personal",
          costUsd: null,
          failed: true,
          goalId: goal.id,
          inputTokens: 0,
          runId: killed.provenance.runId,
        }),
        expect.objectContaining({
          costUsd: 0.0042,
          failed: false,
          inputTokens: 1000,
          runId: retry.provenance.runId,
        }),
      ]),
    );

    await expect(findRun(live.provenance.runId)).resolves.toMatchObject({ failed: null });
    await expect(findRun(legacy.provenance.runId)).resolves.toMatchObject({ failed: null });
  });

  it("keeps a learner's call with its usage, tier and cost, and its cost after the learner leaves", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const call = generation({
      context: {
        contentScope: "personal",
        distinctId: user.id,
        goalId: goal.id,
        traceId: "wrun-1",
      },
    });

    await writeAiCalls([toAiCallRow(call)]);

    const stored = await findRun(call.provenance.runId);

    expect(stored).toMatchObject({
      cacheReadTokens: 600,
      cacheWriteTokens: 100,
      contentScope: "personal",
      costUsd: 0.0042,
      credential: "byok",
      gatewayCostUsd: 0.0041,
      goalId: goal.id,
      inputTokens: 1000,
      latencyMs: 1800,
      model: "openai/gpt-6-sol",
      outputTokens: 300,
      reasoningTokens: 120,
      serviceTier: "flex",
      task: "course-outline",
      traceId: "wrun-1",
      userId: user.id,
    });

    await prisma.user.delete({ where: { id: user.id } });

    await expect(findRun(call.provenance.runId)).resolves.toMatchObject({
      costUsd: 0.0042,
      goalId: null,
      userId: null,
    });
  });

  it("keeps the calls of a learner or goal deleted while they ran, without the link", async () => {
    const user = await userFixture();

    const kept = generation({ context: { distinctId: user.id } });

    const orphaned = generation({
      context: { distinctId: crypto.randomUUID(), goalId: crypto.randomUUID() },
    });

    await writeAiCalls([toAiCallRow(kept), toAiCallRow(orphaned)]);

    await expect(findRun(kept.provenance.runId)).resolves.toMatchObject({ userId: user.id });

    await expect(findRun(orphaned.provenance.runId)).resolves.toMatchObject({
      costUsd: 0.0042,
      goalId: null,
      userId: null,
    });
  });

  it("counts a call that ends after its guest signed up for the account their goal moved to", async () => {
    const account = await userFixture();
    const goal = await goalFixture({ userId: account.id });

    const call = generation({ context: { distinctId: crypto.randomUUID(), goalId: goal.id } });

    await writeAiCalls([toAiCallRow(call)]);

    await expect(findRun(call.provenance.runId)).resolves.toMatchObject({
      goalId: goal.id,
      userId: account.id,
    });
  });

  it("stores system work as shared, and a call billed by length with its seconds", async () => {
    const call = generation({
      context: { distinctId: "zoonk-system" },
      provenance: {
        ...generation().provenance,
        costUsd: 0.05,
        model: "openai/gpt-live-1.1",
        usage: { audioSeconds: 60 },
      },
      task: "live-conversation",
    });

    await writeAiCalls([toAiCallRow(call)]);

    await expect(findRun(call.provenance.runId)).resolves.toMatchObject({
      audioSeconds: 60,
      contentScope: "shared",
      costUsd: 0.05,
      inputTokens: 0,
      userId: null,
    });
  });
});

describe(logAiCall, () => {
  afterEach(() => {
    globalThis.zoonkAiGenerationSinks = undefined;
  });

  it("saves calls in the background, together, once they finish", async () => {
    registerServerSinks();
    const sink = globalThis.zoonkAiGenerationSinks?.get("ai-calls");
    const calls = [generation(), generation(), generation()];

    await Promise.all(calls.map(async (call) => sink?.(call)));

    await expect(findRun(calls[0]?.provenance.runId ?? "")).resolves.toBeNull();

    const saved = await Promise.all(calls.map((call) => waitForRun(call.provenance.runId)));

    expect(saved.map((row) => row.task)).toStrictEqual([
      "course-outline",
      "course-outline",
      "course-outline",
    ]);
  });
});
