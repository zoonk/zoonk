import { prisma } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAllowance } from "../entitlements/get-allowance";
import { getLearnerSummary } from "../learner/summary/get-learner-summary";
import { getTodayView } from "../view-models/today/get-today-view";
import { lapsedDayFixture, readLapsedDayState } from "./_test-utils/entitlement-lapse";
import { SESSION_NOW } from "./_test-utils/session-goal";
import { getStudySession } from "./get-study-session";
import { openStudyBlock } from "./open-block";
import { startStudyBlock } from "./start-study-block";

describe("the frame's explicit Continue after Plus lapses", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("opens the free step the summary previews and Open saves, then replays without a mark", async () => {
    const day = await lapsedDayFixture();
    const summary = await getLearnerSummary();

    expect(summary?.today).toMatchObject({
      blocksLeft: 1,
      next: { sessionId: day.sessionId, title: day.planItems.at(-1)?.titleSnapshot },
    });

    const before = await readLapsedDayState(day.user.id);

    const next = { target: { kind: "next", sessionId: day.sessionId }, timeZone: "UTC" } as const;
    const continued = await openStudyBlock(next);

    expect(continued).toMatchObject({
      opening: { kind: "unwrittenLesson", lessonId: day.planItems.at(-1)?.lessonId },
      status: "ready",
    });

    const shown = await getStudySession({ input: { timeZone: "UTC" }, sessionId: day.sessionId });

    if (shown.status !== "ready") {
      throw new Error("Expected the continued day");
    }

    expect(shown.session.blocks.some((block) => block.kind === "checkpoint")).toBe(false);

    const after = await readLapsedDayState(day.user.id);

    expect(after.plans[0]?.inputVersion).toBe(before.plans[0]!.inputVersion + 1);

    const target = shown.session.blocks.find((block) => block.id === shown.session.nextBlockId);
    const replay = await countDatabaseStatements(() => openStudyBlock(next));

    expect(replay.writes).toBe(0);
    await expect(readLapsedDayState(day.user.id)).resolves.toStrictEqual(after);

    await expect(
      startStudyBlock({ blockId: target!.id, input: {}, sessionId: day.sessionId }),
    ).resolves.toMatchObject({ block: { kind: "learn" }, status: "ready" });

    await expect(getAllowance()).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ kind: "conversation", usedToday: 0 }),
      ]),
    });

    await expect(
      prisma.languageConversation.count({ where: { userId: day.user.id } }),
    ).resolves.toBe(0);
  });

  it("keeps replacement lessons on the action path until their saved block IDs exist", async () => {
    const day = await lapsedDayFixture();
    const lessonId = day.planItems.at(-1)?.lessonId;

    if (!lessonId) {
      throw new Error("Expected a replacement lesson");
    }

    await prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: lessonId } });
    const read = await getTodayView({ goalId: day.goal.id, timeZone: "UTC" });

    if (read.status !== "ready") {
      throw new Error("Expected the lapsed day preview");
    }

    expect(read.today.session.blocks.some((block) => block.screen === "lesson")).toBe(true);
    expect(read.today.session.blocks.every((block) => !block.opensInPlayer)).toBe(true);
  });
});
