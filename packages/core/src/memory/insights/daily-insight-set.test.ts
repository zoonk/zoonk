import { generateMemoryInsight } from "@zoonk/ai/tasks/memory/memory-insight";
import { prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { describe, expect, it, vi } from "vitest";
import { pick, setGoalFixture } from "../../sets/_test-utils/set-goal";
import { claimDailyInsight, writeDailyInsight } from "./daily-insight";

const DATE = new Date("2026-10-07");
const STARTED = new Date("2026-10-07T12:00:00Z");
const FINISHED = new Date("2026-10-07T12:10:00Z");

describe("daily insight by set", () => {
  it("resumes the set that claimed the day and writes from only that set's answers", async () => {
    const { chapters, goal, user } = await setGoalFixture({
      chapters: [{ lessons: 2, title: "Shares" }],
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

    async function finishedSet(number: number, answers: number) {
      const { lesson, steps } = pick(rows, number - 1);
      const step = pick(steps, 1);

      const block = await studySessionBlockFixture({
        completedAt: FINISHED,
        finishedOn: DATE,
        kind: "learn",
        lessonId: lesson.id,
        position: number,
        sessionId: session.id,
        startedAt: STARTED,
        status: "completed",
      });

      const [set] = await Promise.all([
        prisma.goalSet.create({
          data: {
            finishedAt: FINISHED,
            goalId: goal.id,
            number,
            openedAt: STARTED,
            phase: 0,
            stops: {
              create: {
                blockId: block.id,
                key: `lesson:${lesson.id}`,
                kind: "lesson",
                position: 0,
                status: "done",
              },
            },
          },
        }),
        ...Array.from({ length: answers }, (_, index) =>
          attemptFixture({
            answeredAt: new Date(STARTED.getTime() + index * 1000),
            isCorrect: number === 2,
            stepId: step.id,
            studySessionId: session.id,
            userId: user.id,
          }),
        ),
      ]);

      return set.id;
    }

    const [small, enough] = await Promise.all([finishedSet(1, 2), finishedSet(2, 12)]);

    await expect(claimDailyInsight({ ...day, setId: small })).resolves.toBeNull();

    const claim = await claimDailyInsight({ ...day, setId: enough });

    if (!claim) {
      throw new Error("A completed set with enough answers should claim the day");
    }

    await expect(claimDailyInsight({ ...day, setId: small })).resolves.toBeNull();
    await expect(claimDailyInsight({ ...day, setId: enough })).resolves.toStrictEqual(claim);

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
        signals: expect.stringContaining("Answers in this set: 12 on 1 day, 100% right."),
      }),
    );
  });
});
