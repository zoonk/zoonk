import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { resolveCourseRoute } from "../catalog/resolve-catalog-route";
import { listSitemapCourses } from "./courses";
import { listSitemapLibraryChapters } from "./library-chapters";
import { listSitemapLibraryLessons } from "./library-lessons";
import { type SitemapResource, getSitemapPageIds } from "./sitemap-page-ids";

async function listAllPages<Row>({
  list,
  resource,
}: {
  list: (page: number) => Promise<Row[]>;
  resource: SitemapResource;
}): Promise<Row[]> {
  const pages = getSitemapPageIds(resource);
  const rows = await Promise.all(pages.map((page) => list(page)));
  return rows.flat();
}

async function homeChapter({ isPublished = true } = {}) {
  const org = await organizationFixture({ kind: "brand" });

  const course = await courseFixture({ isPublished, language: "pt", organizationId: org.id });

  const chapter = await libraryChapterFixture({ homeCourseId: course.id, language: "pt" });
  return { chapter, course, org };
}

async function listedLessons() {
  return listAllPages({ list: listSitemapLibraryLessons, resource: "library-lessons" });
}

async function listedChapters() {
  return listAllPages({ list: listSitemapLibraryChapters, resource: "library-chapters" });
}

describe(listSitemapLibraryChapters, () => {
  it("leaves out chapters whose home course isn't published", async () => {
    const { chapter } = await homeChapter({ isPublished: false });
    const chapters = await listedChapters();
    const found = chapters.find((item) => item.chapterSlug === chapter.slug);

    expect(found).toBeUndefined();
  });
});

describe("a company whose page was taken down", () => {
  it("leaves every sitemap, and its course page leaves search engines but still opens", async () => {
    const [removed, open] = await Promise.all([homeChapter(), homeChapter()]);

    const [lesson, kept] = await Promise.all(
      [removed, open].map(({ chapter }) => libraryLessonFixture({ homeChapterId: chapter.id })),
    );

    await prisma.orm.public.BrandSite.createAndCount(
      [
        { org: removed.org, removedAt: new Date() },
        { org: open.org, removedAt: null },
      ].map(({ org, removedAt }) => ({ organizationId: org.id, previewKey: org.id, removedAt })),
    );

    const [courses, chapters, lessons, page, openPage] = await Promise.all([
      listAllPages({ list: listSitemapCourses, resource: "courses" }),
      listedChapters(),
      listedLessons(),
      ...[removed, open].map(({ course, org }) =>
        resolveCourseRoute({ brandSlug: org.slug, courseSlug: course.slug }),
      ),
    ]);

    const slugs = [
      ...courses.map(({ courseSlug }) => courseSlug),
      ...chapters.map(({ chapterSlug }) => chapterSlug),
      ...lessons.map(({ lessonSlug }) => lessonSlug),
    ];

    expect(slugs).toStrictEqual(
      expect.arrayContaining([open.course.slug, open.chapter.slug, kept?.slug]),
    );

    expect(slugs).not.toContain(removed.course.slug);
    expect(slugs).not.toContain(removed.chapter.slug);
    expect(slugs).not.toContain(lesson?.slug);
    expect(page).toMatchObject({ isListed: false, kind: "library" });
    expect(openPage).toMatchObject({ isListed: true, kind: "library" });
  });
});

describe(listSitemapLibraryLessons, () => {
  it("never lists private lessons", async () => {
    const [{ chapter }, owner] = await Promise.all([homeChapter(), userFixture()]);

    const lesson = await libraryLessonFixture({
      homeChapterId: chapter.id,
      ownerId: owner.id,
      visibility: "private",
    });

    const lessons = await listedLessons();
    const found = lessons.find((item) => item.lessonSlug === lesson.slug);

    expect(found).toBeUndefined();
  });
});
