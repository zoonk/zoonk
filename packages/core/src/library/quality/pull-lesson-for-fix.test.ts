import { randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { describe, expect, it } from "vitest";
import { pullLessonForFix } from "./pull-lesson-for-fix";

describe(pullLessonForFix, () => {
  it("takes a published lesson out of play once, and leaves a lesson being rewritten alone", async () => {
    const [published, rewriting] = await Promise.all([
      libraryLessonFixture({ contentStatus: "completed" }),
      libraryLessonFixture({ contentRunId: randomUUID(), contentStatus: "running" }),
    ]);

    await expect(pullLessonForFix(published.id)).resolves.toBe(true);
    await expect(pullLessonForFix(published.id)).resolves.toBe(false);
    await expect(pullLessonForFix(rewriting.id)).resolves.toBe(false);

    await expect(
      db.query.lessons.findFirst({ where: { id: published.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "failed" });
  });
});
