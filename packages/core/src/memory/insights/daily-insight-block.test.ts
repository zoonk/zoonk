import { generateMemoryInsight } from "@zoonk/ai/tasks/memory/memory-insight";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { describe, expect, it, vi } from "vitest";
import { pathGoalFixture, pick } from "../../stops/_test-utils/path-goal";
import { claimDailyInsight, writeDailyInsight } from "./daily-insight";

const DATE = new Date("2026-10-07");
const STARTED = new Date("2026-10-07T12:00:00Z");
const FINISHED = new Date("2026-10-07T12:10:00Z");

describe("daily insight by block", () => {
  it("resumes the block that claimed the day and writes from only that block's answers", async () => {
    const { chapters, goal, items, user } = await pathGoalFixture({
      chapters: [{ lessons: 6, title: "Shares" }],
    });

    const { rows } = pick(chapters, 0);

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: DATE,
      userId: user.id,
    });

    const day = {
      date: "2026-10-07",
      endedAt: FINISHED.toISOString(),
      goalId: goal.id,
      timeZone: "UTC",
      userId: user.id,
    };

    async function finishedBlock({ answers, lesson: index }: { answers: number; lesson: number }) {
      const { lesson, steps } = pick(rows, index);
      const step = pick(steps, 1);
      const itemId = items.find((item) => item.lessonId === lesson.id)?.id ?? "";

      await studySessionBlockFixture({
        completedAt: FINISHED,
        finishedOn: DATE,
        kind: "learn",
        lessonId: lesson.id,
        payload: { planItemId: itemId },
        position: index,
        sessionId: session.id,
        startedAt: STARTED,
        status: "completed",
      });

      await Promise.all(
        Array.from({ length: answers }, (_, second) =>
          attemptFixture({
            answeredAt: new Date(STARTED.getTime() + second * 1000),
            isCorrect: answers === 12,
            stepId: step.id,
            studySessionId: session.id,
            userId: user.id,
          }),
        ),
      );

      return itemId;
    }

    const [small, enough] = await Promise.all([
      finishedBlock({ answers: 2, lesson: 0 }),
      finishedBlock({ answers: 12, lesson: 3 }),
    ]);

    await expect(claimDailyInsight({ ...day, itemId: small })).resolves.toBeNull();

    const claim = await claimDailyInsight({ ...day, itemId: enough });

    if (!claim) {
      throw new Error("A finished block with enough answers should claim the day");
    }

    await expect(claimDailyInsight({ ...day, itemId: small })).resolves.toBeNull();
    await expect(claimDailyInsight({ ...day, itemId: enough })).resolves.toStrictEqual(claim);

    const stop = new Error("Received the insight prompt");
    vi.mocked(generateMemoryInsight).mockRejectedValueOnce(stop);

    await expect(
      writeDailyInsight({
        claim,
        endedAt: new Date("2026-10-08T12:10:00Z").toISOString(),
        timeZone: "UTC",
        userId: user.id,
      }),
    ).rejects.toThrow(stop);

    expect(generateMemoryInsight).toHaveBeenCalledWith(
      expect.objectContaining({
        signals: expect.stringContaining("Answers in this block: 12 on 1 day, 100% right."),
      }),
    );
  });
});
