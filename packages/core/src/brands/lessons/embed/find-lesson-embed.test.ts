import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { describe, expect, it } from "vitest";
import { findLessonEmbed } from "./find-lesson-embed";
import { getEmbeddedLesson } from "./get-embedded-lesson";

async function lessonOf({
  course = {},
  site = {},
}: {
  course?: Partial<Parameters<typeof pageCourseFixture>[0]>;
  site?: Parameters<typeof brandSiteFixture>[0];
} = {}) {
  const { organization, product } = await brandSiteFixture(site);
  const place = { organizationId: organization.id, productId: product.id };
  const { lessons } = await pageCourseFixture({ ...place, ...course });
  return { lessonId: foundRow(lessons[0]).id, organization, organizationId: organization.id };
}

describe(findLessonEmbed, () => {
  it("writes one line at the company's zoonk.app address, whatever its title holds", async () => {
    const { lessonId, organization, organizationId } = await lessonOf({
      course: { title: 'Turn on "a" <lamp>' },
    });

    const embed = await findLessonEmbed({ lessonId, organizationId });
    const src = `https://${organization.slug}.zoonk.app/en/embed/${lessonId}`;

    expect(embed?.src).toBe(src);

    expect(embed?.html).toBe(
      `<iframe src="${src}" title="Turn on &quot;a&quot; &lt;lamp&gt;" loading="lazy" width="100%" height="500" style="display:block;width:100%;height:clamp(420px,65svh,520px);border:0;border-radius:16px"></iframe>`,
    );
  });

  it("has none, and plays nothing, while anyone else can't open that lesson", async () => {
    const [shown, hidden, draft, unclaimed, removed, unoffered] = await Promise.all([
      lessonOf(),
      lessonOf({ course: { hiddenAt: new Date() } }),
      lessonOf({ site: { site: { state: "draft" } } }),
      lessonOf({ site: { site: { claimedAt: null } } }),
      lessonOf({ site: { site: { removedAt: new Date() } } }),
      lessonOf({ course: { language: "pt" } }),
    ]);

    const elsewhere = { lessonId: shown.lessonId, organizationId: hidden.organizationId };

    for (const place of [hidden, draft, unclaimed, removed, unoffered, elsewhere]) {
      // oxlint-disable-next-line no-await-in-loop -- One place after another, so a failure names it.
      await expect(findLessonEmbed(place)).resolves.toBeNull();
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await expect(getEmbeddedLesson(place)).resolves.toBeNull();
    }

    await expect(getEmbeddedLesson(shown)).resolves.toMatchObject({ id: shown.lessonId });

    await expect(getEmbeddedLesson({ ...shown, lessonId: "not-an-id" })).resolves.toBeNull();

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "pt"] })
      .where(eq(tables.brandSites.organizationId, unoffered.organizationId));

    await expect(findLessonEmbed(unoffered)).resolves.toMatchObject({
      src: expect.stringContaining("/pt/embed/"),
    });
  });

  it("leaves every language with the lesson it says again", async () => {
    const { organization, product } = await brandSiteFixture({ site: { languages: ["en", "pt"] } });
    const organizationId = organization.id;
    const teaches = { lessons: 3, organizationId, productId: product.id };
    const original = await pageCourseFixture(teaches);

    const translated = await pageCourseFixture({
      ...teaches,
      language: "pt",
      originalId: original.course.id,
    });

    const [gone, stays] = translated.lessons.map(({ id }) => ({ lessonId: id, organizationId }));

    await db
      .delete(tables.chapterLessons)
      .where(eq(tables.chapterLessons.lessonId, foundRow(original.lessons[0]).id));

    await expect(getEmbeddedLesson(foundRow(gone))).resolves.toBeNull();
    await expect(findLessonEmbed(foundRow(stays))).resolves.not.toBeNull();
  });
});
