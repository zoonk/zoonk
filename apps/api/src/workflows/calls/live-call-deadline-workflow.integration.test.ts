import { waitForSleep } from "@workflow/vitest";
import { hangUpLiveCallSession } from "@zoonk/ai/tasks/language/live-call-session";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import { liveCallDeadlineWorkflow } from "./live-call-deadline-workflow";

vi.mock("@zoonk/ai/tasks/language/live-call-session", () => ({
  createLiveCallSession: vi.fn(),
  hangUpLiveCallSession: vi.fn(),
  isLiveCallAvailable: vi.fn(() => true),
}));

const HELD_SECONDS = 60;

async function liveConnection() {
  const user = await userFixture();
  const startedAt = new Date();
  const providerSessionId = `live_${crypto.randomUUID()}`;

  const connection = await prisma.liveCallConnection.create({
    data: {
      conversationId: crypto.randomUUID(),
      costMicros: 72_500,
      deadlineAt: new Date(startedAt.getTime() + MS_PER_HOUR),
      heldSeconds: HELD_SECONDS,
      providerSessionId,
      startedAt,
      state: "live",
      userId: user.id,
    },
  });

  await prisma.usageRecord.create({
    data: {
      costMicros: connection.costMicros,
      kind: "conversation",
      seconds: HELD_SECONDS,
      targetId: connection.id,
      userId: user.id,
    },
  });

  return connection;
}

describe(liveCallDeadlineWorkflow, () => {
  beforeEach(() => {
    vi.mocked(hangUpLiveCallSession).mockReset();
  });

  it("[1] sleeps until the deadline, then hangs the call up and settles it", async () => {
    const connection = await liveConnection();

    const run = await start(liveCallDeadlineWorkflow, [
      { connectionId: connection.id, deadlineAt: connection.deadlineAt },
    ]);

    const sleepId = await waitForSleep(run);

    expect(hangUpLiveCallSession).not.toHaveBeenCalled();

    await getRun(run.runId).wakeUp({ correlationIds: [sleepId] });
    await run.returnValue;

    expect(hangUpLiveCallSession).toHaveBeenCalledExactlyOnceWith(connection.providerSessionId);

    await expect(
      prisma.liveCallConnection.findUniqueOrThrow({ where: { id: connection.id } }),
    ).resolves.toMatchObject({ endReason: "deadline", state: "ended" });

    await expect(
      prisma.usageRecord.findFirstOrThrow({ where: { targetId: connection.id } }),
    ).resolves.toMatchObject({ seconds: expect.any(Number) });
  });

  it("[1] ends a call whose hangup OpenAI didn't confirm without trying again", async () => {
    const connection = await liveConnection();
    vi.mocked(hangUpLiveCallSession).mockRejectedValueOnce(new Error("OpenAI is unavailable"));

    const run = await start(liveCallDeadlineWorkflow, [
      { connectionId: connection.id, deadlineAt: connection.deadlineAt },
    ]);

    await getRun(run.runId).wakeUp({ correlationIds: [await waitForSleep(run)] });
    await run.returnValue;

    expect(hangUpLiveCallSession).toHaveBeenCalledOnce();

    await expect(
      prisma.liveCallConnection.findUniqueOrThrow({ where: { id: connection.id } }),
    ).resolves.toMatchObject({ endReason: "deadline", endUnconfirmed: true, state: "ended" });
  });
});
