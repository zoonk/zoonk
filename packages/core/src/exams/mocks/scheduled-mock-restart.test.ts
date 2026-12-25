import { db, eq, foundRow, matching, sameAs, tables } from "@zoonk/db";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { getBlockElapsedMs } from "../../sessions/_utils/block-timing";
import { readBlockPayload } from "../../sessions/block-payload";
import { startStudyBlock } from "../../sessions/start-study-block";
import { answerRight, scheduledMockSetup } from "./_test-utils/scheduled-mock";
import { finishAndSettle } from "./_test-utils/settle-handed-in";
import { startMock } from "./_test-utils/start-mock-block";
import { mockConditionsSchema } from "./mock-contract";

describe("starting a mock linked to a study block", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("stops the expired block's focus clock while a replacement paper is preparing", async () => {
    const { blockId, goal } = await scheduledMockSetup();

    await expect(startMock({ blockId, input: {} })).resolves.toMatchObject({ status: "ready" });

    await db
      .update(tables.items)
      .set({ retiredAt: SESSION_NOW })
      .where(matching.items({ examBlueprintId: sameAs(goal.examBlueprintId), mockOnly: true }));

    vi.setSystemTime(SESSION_NOW.getTime() + 90 * MS_PER_MINUTE);

    await expect(startMock({ blockId, input: {} })).resolves.toMatchObject({ status: "preparing" });

    const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));

    expect.soft(block).toMatchObject({ startedAt: null, status: "active" });
    expect.soft(getBlockElapsedMs({ block, now: new Date(Date.now() + MS_PER_MINUTE) })).toBe(0);

    await expect(
      startStudyBlock({ blockId, input: {}, sessionId: block.sessionId }),
    ).resolves.toMatchObject({ status: "preparing" });
  });

  it("finishes a legacy block with the questions its sitting served", async () => {
    const { blockId, skills } = await scheduledMockSetup();
    const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));

    const legacy = await Promise.all(
      Array.from({ length: 9 }, () =>
        itemFixture({ content: choiceItemContent(), skillId: skills[0]!.id }),
      ),
    );

    await db
      .update(tables.studySessionBlocks)
      .set({ payload: { ...readBlockPayload(block), itemIds: legacy.map((item) => item.id) } })
      .where(eq(tables.studySessionBlocks.id, blockId));

    await expect(startMock({ blockId, input: {} })).resolves.toMatchObject({ status: "ready" });

    const sitting = foundRow(await db.query.mockExams.findFirst({ where: { blockId } }));

    const picked = mockConditionsSchema
      .parse(sitting.conditions)
      .sections.flatMap((part) => part.itemIds);

    expect(picked).toHaveLength(9);
    expect(picked).not.toStrictEqual(expect.arrayContaining(legacy.map((item) => item.id)));

    await answerRight({ blockId, count: picked.length });

    await expect(finishAndSettle({ blockId, input: {} })).resolves.toMatchObject({
      status: "finished",
    });

    const finished = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }),
    );

    expect(finished.status).toBe("completed");
    expect(readBlockPayload(finished).itemIds).toStrictEqual(picked);
  });
});
