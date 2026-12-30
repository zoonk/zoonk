import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { PATH_NOW, pathGoalFixture } from "../stops/_test-utils/path-goal";
import { listCoversAhead } from "./covers-ahead";

const CHAPTERS = ["One", "Two", "Three", "Four", "Five"].map((title) => ({ lessons: 2, title }));

describe(listCoversAhead, () => {
  it("writes only what a learner is about to reach, and one stage of it for a guest", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons, user } = await pathGoalFixture({ chapters: CHAPTERS });
    const chapterIds = [...new Set(lessons.flatMap((lesson) => lesson.homeChapterId ?? []))];

    const ahead = await listCoversAhead(goal.id);

    expect(ahead).toMatchObject({ guestId: null, userId: user.id });
    expect(ahead?.chapterIds.toSorted()).toStrictEqual(chapterIds.slice(0, 3).toSorted());

    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));

    await expect(listCoversAhead(goal.id)).resolves.toStrictEqual({
      chapterIds: chapterIds.slice(0, 1),
      guestId: user.id,
      userId: user.id,
    });
  });
});
