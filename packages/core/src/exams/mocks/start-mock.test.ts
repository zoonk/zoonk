import { db, eq, foundRow, tables } from "@zoonk/db";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { studySessionBlockFixture } from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { readBlockPayload } from "../../sessions/block-payload";
import { startStudyBlock } from "../../sessions/start-study-block";
import { scheduledMockSetup } from "./_test-utils/scheduled-mock";
import { settleHandedInMocks } from "./_test-utils/settle-handed-in";
import { startMock } from "./_test-utils/start-mock-block";
import { handInMock } from "./_utils/hand-in-mock";
import { getAskedItemIds } from "./_utils/mock-sections";
import { findOwnedMock } from "./_utils/owned-mock";

async function openOtherBlock(blockId: string) {
  const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));

  const other = await studySessionBlockFixture({
    kind: "practice",
    sessionId: block.sessionId,
    status: "active",
  });

  await expect(
    startStudyBlock({ blockId: other.id, input: {}, sessionId: block.sessionId }),
  ).resolves.toMatchObject({ status: "ready" });

  return other;
}

describe("scheduled mock focus", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resumes an active sitting's block clock without restarting the sitting", async () => {
    const { blockId } = await scheduledMockSetup();

    await expect(startMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "ready" });

    const sitting = foundRow(await db.query.mockExams.findFirst({ where: { blockId } }));

    vi.setSystemTime(new Date(SESSION_NOW.getTime() + 2 * MS_PER_MINUTE));
    const other = await openOtherBlock(blockId);

    const paused = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }),
    );

    expect(readBlockPayload(paused).timing).toStrictEqual({
      activeAt: null,
      clock: null,
      elapsedMs: 2 * MS_PER_MINUTE,
    });

    const resumedAt = new Date(SESSION_NOW.getTime() + 6 * MS_PER_MINUTE);
    vi.setSystemTime(resumedAt);

    await expect(startMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "ready" });

    const [resumed, left] = await Promise.all([
      db.query.studySessionBlocks.findFirst({ where: { id: blockId } }).then(foundRow),
      db.query.studySessionBlocks.findFirst({ where: { id: other.id } }).then(foundRow),
    ]);

    expect(readBlockPayload(resumed).timing).toStrictEqual({
      activeAt: resumedAt.toISOString(),
      clock: null,
      elapsedMs: 2 * MS_PER_MINUTE,
    });

    expect(readBlockPayload(left).timing).toStrictEqual({
      activeAt: null,
      clock: null,
      elapsedMs: 4 * MS_PER_MINUTE,
    });

    await expect(
      db.query.mockExams.findFirst({ where: { blockId } }).then(foundRow),
    ).resolves.toStrictEqual(sitting);
  });

  it("keeps the latest paused clock when completion replaces reserved questions with those asked", async () => {
    const { blockId, skills } = await scheduledMockSetup();
    await startMock({ blockId, input: {} });

    const [block, reserved] = await Promise.all([
      db.query.studySessionBlocks.findFirst({ where: { id: blockId } }).then(foundRow),
      itemFixture({ content: choiceItemContent(), skillId: skills[0]?.id ?? "" }),
    ]);

    const payload = readBlockPayload(block);

    await db
      .update(tables.studySessionBlocks)
      .set({ payload: { ...payload, itemIds: [...payload.itemIds, reserved.id] } })
      .where(eq(tables.studySessionBlocks.id, blockId));

    const found = await findOwnedMock(blockId);

    if (found.status !== "ready" || !found.owned.mock) {
      throw new Error("Expected the running scheduled mock");
    }

    vi.setSystemTime(new Date(SESSION_NOW.getTime() + 2 * MS_PER_MINUTE));
    await openOtherBlock(blockId);
    vi.setSystemTime(new Date(SESSION_NOW.getTime() + 6 * MS_PER_MINUTE));

    await handInMock({ mock: found.owned.mock, owned: found.owned, timeZone: "UTC" });
    await settleHandedInMocks(found.owned.userId);

    const completed = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }),
    );

    const kept = readBlockPayload(completed);

    expect(completed.status).toBe("completed");

    expect(kept.itemIds).toStrictEqual(
      getAskedItemIds(found.owned.mock.conditions).map((entry) => entry.itemId),
    );

    expect(kept.timing).toStrictEqual({
      activeAt: null,
      clock: null,
      elapsedMs: 2 * MS_PER_MINUTE,
    });
  });
});
