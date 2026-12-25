import { randomUUID } from "node:crypto";
import { db, eq, matching, tables } from "@zoonk/db";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { linkGuestAccount } from "../../../../../auth/src/guests/link-guest-account";
import { useIsolatedBudgetDay } from "../../../_test-utils/isolated-budget-day";
import { mockGuestSession, mockSession } from "../../../_test-utils/mock-session";
import { readGuestSpentMicros } from "../../../entitlements/_utils/guest-spend-budget";
import { GUEST_DAILY_SPEND_BUDGET_MICROS, getUsageRule } from "../../../entitlements/limits";
import { scriptedSandbox } from "./_test-utils/scripted-sandbox";
import { runLearnerProgram } from "./run-learner-program";
import { type CodeRunInput, codeRunInputSchema } from "./sandbox-contract";
import { sandboxDriver } from "./sandbox-driver";
import { sandboxCostMicros } from "./sandbox-languages";

vi.mock("./sandbox-driver", () => ({ sandboxDriver: { fork: vi.fn(), reuse: vi.fn() } }));

function program(language: CodeRunInput["language"] = "cpp"): CodeRunInput {
  return { code: "example", language, requestId: randomUUID() };
}

async function finish(admission: Awaited<ReturnType<typeof runLearnerProgram>>) {
  if (admission.status !== "start") {
    throw new Error(`Expected an admission, got ${admission.status}`);
  }

  return admission.run(() => {});
}

describe("learner code run admission", () => {
  it("admits one run across languages and replays a request without calling the driver again", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const first = program();
    const second = program("java");
    const admissions = await Promise.all([runLearnerProgram(first), runLearnerProgram(second)]);
    const started = admissions.findIndex(({ status }) => status === "start");
    const admitted = started === 0 ? first : second;
    const winner = admissions.find(({ status }) => status === "start");

    expect(admissions.map(({ status }) => status).toSorted()).toStrictEqual([
      "alreadyRunning",
      "start",
    ]);

    if (!winner) {
      throw new Error("No run was admitted");
    }

    await expect(runLearnerProgram(admitted)).resolves.toStrictEqual({ status: "alreadyRunning" });
    expect(sandboxDriver.fork).not.toHaveBeenCalled();

    const [row] = await db.query.codeRuns.findMany({ where: { userId: user.id } });

    const [charge] = await db.query.usageRecords.findMany({
      where: { kind: "codeRun", userId: user.id },
    });

    expect(charge).toMatchObject({
      costMicros: sandboxCostMicros(admitted.language),
      targetId: row?.id,
    });

    vi.mocked(sandboxDriver.fork).mockResolvedValueOnce(
      scriptedSandbox({ run: { stdout: "hello" } }),
    );

    const result = await finish(winner);

    await expect(runLearnerProgram(admitted)).resolves.toStrictEqual({ result, status: "replay" });
    expect(sandboxDriver.fork).toHaveBeenCalledOnce();
  });

  it("reuses the latest finished sandbox for the same language and forks when reuse fails", async () => {
    const sent = recordFailureReports();
    const user = await userFixture();
    mockSession(user.id);
    vi.mocked(sandboxDriver.fork).mockResolvedValue(scriptedSandbox());

    vi.mocked(sandboxDriver.reuse)
      .mockResolvedValueOnce(scriptedSandbox())
      .mockRejectedValueOnce(new Error("Session ended"));

    const first = await finish(await runLearnerProgram(program()));
    const second = await finish(await runLearnerProgram(program()));
    await finish(await runLearnerProgram(program()));

    const rows = await db.query.codeRuns.findMany({
      where: { id: { in: [first.runId, second.runId] } },
    });

    expect(new Set(rows.map(({ sandboxName }) => sandboxName)).size).toBe(1);
    expect(sandboxDriver.fork).toHaveBeenCalledTimes(2);
    expect(sandboxDriver.reuse).toHaveBeenCalledTimes(2);
    expect(sent).toStrictEqual([]);
  });

  it("charges nothing and reports once when no sandbox ever ran the program", async () => {
    const sent = recordFailureReports();
    const user = await userFixture();
    mockSession(user.id);
    vi.mocked(sandboxDriver.fork).mockResolvedValueOnce(scriptedSandbox());
    await finish(await runLearnerProgram(program()));

    const unwritable = scriptedSandbox();
    unwritable.write.mockRejectedValueOnce(new Error("Session ended"));
    vi.mocked(sandboxDriver.reuse).mockResolvedValueOnce(unwritable);
    const down = new Error("Sandbox API is down");
    vi.mocked(sandboxDriver.fork).mockRejectedValueOnce(down);

    const input = program();
    const lost = await finish(await runLearnerProgram(input));

    expect(lost.stop).toBe("unavailable");

    await expect(runLearnerProgram(input)).resolves.toStrictEqual({
      result: lost,
      status: "replay",
    });

    expect(sent).toStrictEqual([
      {
        error: down,
        key: input.language,
        operation: "A learner's program couldn't run",
        tags: { "code_run.id": lost.runId },
      },
    ]);

    await expect(db.query.codeRuns.findFirst({ where: { id: lost.runId } })).resolves.toMatchObject(
      { finishedAt: expect.any(Date), stop: "unavailable" },
    );

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "codeRun", userId: user.id })),
    ).resolves.toBe(1);
  });

  it("keeps the charge for a program that started and runs it only once", async () => {
    const user = await userFixture();
    mockSession(user.id);
    vi.mocked(sandboxDriver.fork).mockResolvedValueOnce(scriptedSandbox());
    await finish(await runLearnerProgram(program()));

    const failing = scriptedSandbox();

    failing.run.mockImplementation(({ args: [phase] }) =>
      phase === "run" ? Promise.reject(new Error("Session ended")) : Promise.resolve(0),
    );

    vi.mocked(sandboxDriver.reuse).mockResolvedValueOnce(failing);

    await expect(finish(await runLearnerProgram(program()))).resolves.toMatchObject({
      stop: "unavailable",
    });

    expect(failing.stop).toHaveBeenCalledOnce();
    expect(sandboxDriver.fork).toHaveBeenCalledOnce();

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "codeRun", userId: user.id })),
    ).resolves.toBe(2);
  });

  it("forks fresh after a run that timed out", async () => {
    const user = await userFixture();
    mockSession(user.id);

    vi.mocked(sandboxDriver.fork)
      .mockResolvedValueOnce(scriptedSandbox({ run: { exitCode: 137 } }))
      .mockResolvedValueOnce(scriptedSandbox());

    await expect(finish(await runLearnerProgram(program()))).resolves.toMatchObject({
      stop: "timeout",
    });

    await expect(finish(await runLearnerProgram(program()))).resolves.toMatchObject({
      stop: "done",
    });

    expect(sandboxDriver.reuse).not.toHaveBeenCalled();
    expect(sandboxDriver.fork).toHaveBeenCalledTimes(2);
  });

  it("finishes the run when its delivery fails", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const admission = await runLearnerProgram(program());

    if (admission.status !== "start") {
      throw new Error(`Expected an admission, got ${admission.status}`);
    }

    await expect(
      admission.run(() => {
        throw new Error("Stream closed");
      }),
    ).rejects.toThrow("Stream closed");

    await expect(
      db.query.codeRuns.findFirst({ where: { userId: user.id } }),
    ).resolves.toMatchObject({ finishedAt: expect.any(Date), stop: "unavailable" });

    await expect(runLearnerProgram(program())).resolves.toMatchObject({ status: "start" });
  });

  it("refunds only the guest run that never started, on the day it was claimed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      await useIsolatedBudgetDay();
      const user = await userFixture();
      mockGuestSession(user.id);
      const claimedAt = new Date();
      const started = program();
      const unavailable = program("java");
      const startedCost = sandboxCostMicros(started.language);
      const unavailableCost = sandboxCostMicros(unavailable.language);

      vi.mocked(sandboxDriver.fork)
        .mockResolvedValueOnce(scriptedSandbox())
        .mockRejectedValueOnce(new Error("Sandbox API is down"));

      const completed = await finish(await runLearnerProgram(started));

      expect(completed.stop).toBe("done");
      await expect(readGuestSpentMicros(claimedAt)).resolves.toBe(startedCost);

      const admission = await runLearnerProgram(unavailable);

      await expect(readGuestSpentMicros(claimedAt)).resolves.toBe(startedCost + unavailableCost);

      vi.setSystemTime(new Date(claimedAt.getTime() + MS_PER_DAY));

      const failed = await finish(admission);

      expect(failed.stop).toBe("unavailable");
      await expect(readGuestSpentMicros(claimedAt)).resolves.toBe(startedCost);

      const records = await db.query.usageRecords.findMany({
        where: { kind: "codeRun", userId: user.id },
      });

      expect(records.map(({ targetId }) => targetId)).toStrictEqual([completed.runId]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("settles a failed sandbox fork and refunds the guest charge after account linking", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      await useIsolatedBudgetDay();
      const claimedAt = new Date();
      const [account, guest] = await Promise.all([userFixture(), userFixture()]);
      await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));
      mockGuestSession(guest.id);

      const input = program("java");
      const admission = await runLearnerProgram(input);

      expect(admission.status).toBe("start");

      const cost = sandboxCostMicros(input.language);

      await expect(readGuestSpentMicros(claimedAt)).resolves.toBe(cost);

      const forking = Promise.withResolvers<null>();
      const linked = Promise.withResolvers<null>();

      vi.mocked(sandboxDriver.fork).mockImplementationOnce(async () => {
        forking.resolve(null);
        await linked.promise;
        throw new Error("Sandbox API is down");
      });

      const settling = finish(admission);
      await forking.promise;

      try {
        await linkGuestAccount({ account, guestUserId: guest.id });
      } finally {
        linked.resolve(null);
      }

      const result = await settling;

      expect(result.stop).toBe("unavailable");

      const run = await db.query.codeRuns.findFirst({ where: { id: result.runId } });

      expect(run).toMatchObject({
        finishedAt: expect.any(Date),
        stop: "unavailable",
        userId: account.id,
      });

      await expect(
        db.$count(
          tables.usageRecords,
          matching.usageRecords({ kind: "codeRun", targetId: result.runId }),
        ),
      ).resolves.toBe(0);

      await expect(readGuestSpentMicros(claimedAt)).resolves.toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets a lost run expire and replays its request as unavailable", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const lost = program();
    const id = randomUUID();

    await db
      .insert(tables.codeRuns)
      .values({
        id,
        language: lost.language,
        requestId: lost.requestId,
        sandboxName: `run-${id}`,
        startedAt: new Date(Date.now() - 120_000),
        userId: user.id,
      });

    await expect(runLearnerProgram(lost)).resolves.toMatchObject({
      result: { runId: id, stop: "unavailable" },
      status: "replay",
    });

    await expect(runLearnerProgram(program("java"))).resolves.toMatchObject({ status: "start" });
    expect(sandboxDriver.fork).not.toHaveBeenCalled();
  });

  it("refuses a capped learner before writing a run or calling the driver", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await usageRecordsFixture({
      count: getUsageRule({ kind: "codeRun", tier: "free" }).day ?? 0,
      kind: "codeRun",
      userId: user.id,
    });

    await expect(runLearnerProgram(program())).resolves.toMatchObject({
      limit: { period: "day", resource: "codeRun" },
      status: "limitReached",
    });

    await expect(db.$count(tables.codeRuns, eq(tables.codeRuns.userId, user.id))).resolves.toBe(0);
    expect(sandboxDriver.fork).not.toHaveBeenCalled();
  });

  it("refuses a guest when the shared budget is spent", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      await useIsolatedBudgetDay();
      const user = await userFixture();
      mockGuestSession(user.id);
      const now = new Date();

      await db
        .insert(tables.guestSpendDays)
        .values({
          day: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
          spentMicros: GUEST_DAILY_SPEND_BUDGET_MICROS,
        });

      await expect(runLearnerProgram(program())).resolves.toStrictEqual({
        status: "signUpRequired",
      });

      await expect(db.$count(tables.codeRuns, eq(tables.codeRuns.userId, user.id))).resolves.toBe(
        0,
      );

      expect(sandboxDriver.fork).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("bounds the source by UTF-8 bytes", () => {
    expect(codeRunInputSchema.safeParse({ ...program(), code: "é".repeat(32_768) }).success).toBe(
      true,
    );

    expect(codeRunInputSchema.safeParse({ ...program(), code: "é".repeat(32_769) }).success).toBe(
      false,
    );
  });
});
