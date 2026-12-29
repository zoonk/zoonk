import { randomUUID } from "node:crypto";
import { db, eq, matching, tables } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { describe, expect, it } from "vitest";
import { payingCompany } from "../_test-utils/company-learner";
import { freezeClock } from "../_test-utils/frozen-clock";
import { holdChapterCovers } from "../brands/billing/hold-chapter-covers";
import { PATH_NOW, pathGoalFixture, pick } from "../stops/_test-utils/path-goal";
import { listCoversAhead } from "./covers-ahead";

const CHAPTERS = ["One", "Two", "Three", "Four", "Five"].map((title) => ({ lessons: 4, title }));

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

    await db
      .update(tables.lessons)
      .set({ coverLine: "Written already." })
      .where(matching.lessons({ homeChapterId: pick(chapterIds, 0) }));

    await expect(listCoversAhead(goal.id)).resolves.toMatchObject({ chapterIds: [] });
  });
});

async function companyChapter(organizationId: string): Promise<string> {
  const chapter = await libraryChapterFixture({ organizationId });
  return chapter.id;
}

describe(holdChapterCovers, () => {
  it("has a company pay for its own chapter's covers, and wait while its limit is full", async () => {
    const [company, full] = await Promise.all([payingCompany(), payingCompany({ limit: 49 })]);

    const [own, waiting] = await Promise.all(
      [company, full].map(({ organizationId }) => companyChapter(organizationId)),
    );

    const ask = { guestId: null, runId: randomUUID() };

    await expect(holdChapterCovers({ ...ask, chapterId: own ?? "" })).resolves.toStrictEqual({
      holdId: expect.any(String),
      status: "ready",
    });

    await expect(holdChapterCovers({ ...ask, chapterId: waiting ?? "" })).resolves.toStrictEqual({
      status: "waiting",
    });
  });
});
