import { db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it } from "vitest";
import { deleteSetup, putUnseenAway } from "./setup-content";

describe(putUnseenAway, () => {
  it("leaves a lesson people find in a course of the page there, when the rest is deleted for good", async () => {
    const [{ organization, product }, hidden] = await Promise.all([
      brandSiteFixture(),
      brandFixture(),
    ]);

    const teaches = { organizationId: organization.id, productId: product.id };

    const [live, unpublished] = await Promise.all([
      pageCourseFixture({ ...teaches, lessons: 2 }),
      pageCourseFixture({ ...teaches, lessons: 2, position: null, title: "Not yet" }),
    ]);

    const [shared, own] = unpublished.lessons.map(foundRow);

    const { chapterId } = foundRow(
      await db.query.courseChapters.findFirst({ where: { courseId: live.course.id } }),
    );

    await db
      .insert(tables.chapterLessons)
      .values({ chapterId, lessonId: shared?.id ?? "", position: 9 });

    await db.transaction((tx) => putUnseenAway(tx, { from: organization.id, to: hidden.id }));

    const find = (id = "") => db.query.lessons.findFirst({ where: { id } });

    await expect(find(own?.id)).resolves.toMatchObject({ organizationId: hidden.id });

    await db.transaction((tx) => deleteSetup(tx, hidden.id));

    await expect(find(own?.id)).resolves.toBeUndefined();

    await expect(find(shared?.id)).resolves.toMatchObject({
      homeChapterId: chapterId,
      organizationId: organization.id,
    });
  });
});
