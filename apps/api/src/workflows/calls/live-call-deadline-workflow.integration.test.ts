import { waitForSleep } from "@workflow/vitest";
import { GEMINI_LIVE_MODEL } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-model";
import { closeGeminiLiveSession } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session";
import { db, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import { liveCallDeadlineWorkflow } from "./live-call-deadline-workflow";

vi.mock("@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session", () => ({
  closeGeminiLiveSession: vi.fn(),
  connectGeminiLiveSession: vi.fn(),
  createGeminiLiveSession: vi.fn(),
  isGeminiLiveAvailable: vi.fn(() => true),
}));

const HELD_SECONDS = 60;

async function liveConnection() {
  const user = await userFixture();
  const startedAt = new Date();
  const providerSessionId = `live_${crypto.randomUUID()}`;

  const connection = foundRow(
    await db
      .insert(tables.liveCallConnections)
      .values({
        conversationId: crypto.randomUUID(),
        costMicros: 72_500,
        deadlineAt: new Date(startedAt.getTime() + MS_PER_HOUR),
        heldSeconds: HELD_SECONDS,
        liveModel: GEMINI_LIVE_MODEL,
        providerSessionId,
        startedAt,
        state: "live",
        userId: user.id,
      })
      .returning(),
  );

  await db
    .insert(tables.usageRecords)
    .values({
      costMicros: connection.costMicros,
      kind: "conversation",
      seconds: HELD_SECONDS,
      targetId: connection.id,
      userId: user.id,
    });

  return connection;
}

describe(liveCallDeadlineWorkflow, () => {
  beforeEach(() => {
    vi.mocked(closeGeminiLiveSession).mockReset().mockResolvedValue("ended");
  });

  it("[1] sleeps until the deadline, then settles the call", async () => {
    const connection = await liveConnection();

    const run = await start(liveCallDeadlineWorkflow, [
      { connectionId: connection.id, deadlineAt: connection.deadlineAt },
    ]);

    const sleepId = await waitForSleep(run);

    expect(closeGeminiLiveSession).not.toHaveBeenCalled();

    await getRun(run.runId).wakeUp({ correlationIds: [sleepId] });
    await run.returnValue;

    expect(closeGeminiLiveSession).toHaveBeenCalledExactlyOnceWith(connection.providerSessionId);

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: connection.id } }).then(foundRow),
    ).resolves.toMatchObject({ endReason: "deadline", state: "ended" });

    await expect(
      db.query.usageRecords.findFirst({ where: { targetId: connection.id } }).then(foundRow),
    ).resolves.toMatchObject({ seconds: expect.any(Number) });
  });

  it("[1] asks again about a call an app still holds, and settles it once that app is gone", async () => {
    const connection = await liveConnection();
    vi.mocked(closeGeminiLiveSession).mockResolvedValueOnce("held");

    const run = await start(liveCallDeadlineWorkflow, [
      { connectionId: connection.id, deadlineAt: connection.deadlineAt },
    ]);

    const deadline = await waitForSleep(run);
    await getRun(run.runId).wakeUp({ correlationIds: [deadline] });
    await vi.waitFor(() => expect(closeGeminiLiveSession).toHaveBeenCalledOnce());

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: connection.id } }).then(foundRow),
    ).resolves.toMatchObject({ state: "live" });

    await getRun(run.runId).wakeUp({ correlationIds: [await waitForSleep(run)] });
    await run.returnValue;

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: connection.id } }).then(foundRow),
    ).resolves.toMatchObject({ endReason: "deadline", state: "ended" });
  });
});
