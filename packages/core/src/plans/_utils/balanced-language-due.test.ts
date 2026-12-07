import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { toBlockPayload } from "../../sessions/block-payload";
import { isBalancedLanguageDue } from "./balanced-language-due";

const now = new Date("2026-12-06T12:00:00Z");

async function history(days: number[], skipped: (day: number) => boolean) {
  const user = await userFixture();

  const goal = await goalFixture({
    details: { languageFocus: "conversation" },
    kind: "language",
    targetLanguage: "es",
    userId: user.id,
  });

  await Promise.all(
    days.map(async (day) => {
      const createdAt = new Date(now.getTime() - day * MS_PER_DAY);

      const session = await studySessionFixture({
        goalId: goal.id,
        localDate: toUTCMidnight(createdAt),
        userId: goal.userId,
      });

      const chapterId = crypto.randomUUID();

      await studySessionBlockFixture({
        createdAt,
        kind: "checkpoint",
        payload: toBlockPayload({
          checkpoint: {
            call: true,
            kind: "weekly",
            mock: false,
            passMark: 0,
            phase: null,
            rematch: false,
            timeLimitMinutes: null,
            unitCall: { chapterId, minutes: 1 },
          },
          ...(skipped(day) && { skippedAt: createdAt.toISOString() }),
        }),
        sessionId: session.id,
        status: skipped(day) ? "skipped" : "completed",
      });
    }),
  );

  return isBalancedLanguageDue({ db: prisma, goal, now });
}

describe(isBalancedLanguageDue, () => {
  it("ignores old skips after the learner starts taking recent calls", async () => {
    await expect(history([28, 27, 26, 25, 24, 12, 8, 4, 1], (day) => day > 14)).resolves.toBe(
      false,
    );
  });

  it("notices recent skips after a long history of taking calls", async () => {
    await expect(
      history([28, 27, 26, 25, 24, 12, 8, 4, 1], (day) => day < 14 && day !== 1),
    ).resolves.toBe(true);
  });

  it("waits for fourteen days and four recent calls", async () => {
    await expect(history([12, 8, 4, 1], () => true)).resolves.toBe(false);
    await expect(history([28, 8, 4, 1], () => true)).resolves.toBe(false);
  });
});
