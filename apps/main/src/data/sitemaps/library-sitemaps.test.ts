import { db, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { resolveCourseRoute } from "../catalog/resolve-catalog-route";
import { listSitemapBrands } from "./brands";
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

async function homeChapter() {
  const org = await organizationFixture({ kind: "brand" });

  const course = await courseFixture({ isPublished: true, language: "pt", organizationId: org.id });

  const chapter = await libraryChapterFixture({ homeCourseId: course.id, language: "pt" });
  return { chapter, course, org };
}

/** What a company gets when somebody adds it to their work: a page with one line on it. */
async function addAsWorkplace(organizationId: string) {
  await Promise.all([
    db
      .insert(tables.brandLookups)
      .values({ key: organizationId, organizationId, runId: organizationId }),
    db
      .insert(tables.brandPages)
      .values({ example: "", language: "pt", line: "Faz barcos.", organizationId }),
  ]);
}

async function listedBrands() {
  return listAllPages({ list: listSitemapBrands, resource: "brands" });
}

async function listedLessons() {
  return listAllPages({ list: listSitemapLibraryLessons, resource: "library-lessons" });
}

async function listedChapters() {
  return listAllPages({ list: listSitemapLibraryChapters, resource: "library-chapters" });
}

describe("a company whose page was taken down", () => {
  it("leaves every sitemap, and its course page leaves search engines but still opens", async () => {
    const [removed, open] = await Promise.all([homeChapter(), homeChapter()]);

    const [lesson, kept] = await Promise.all(
      [removed, open].map(({ chapter }) => libraryLessonFixture({ homeChapterId: chapter.id })),
    );

    await db.insert(tables.brandSites).values(
      [
        { org: removed.org, removedAt: new Date() },
        { org: open.org, removedAt: null },
      ].map(({ org, removedAt }) => ({ organizationId: org.id, previewKey: org.id, removedAt })),
    );

    await Promise.all([removed, open].map(({ org }) => addAsWorkplace(org.id)));

    const [brands, courses, chapters, lessons, page, openPage] = await Promise.all([
      listedBrands(),
      listAllPages({ list: listSitemapCourses, resource: "courses" }),
      listedChapters(),
      listedLessons(),
      ...[removed, open].map(({ course, org }) =>
        resolveCourseRoute({ brandSlug: org.slug, courseSlug: course.slug }),
      ),
    ]);

    const slugs = [
      ...brands.map(({ slug }) => slug),
      ...courses.map(({ courseSlug }) => courseSlug),
      ...chapters.map(({ chapterSlug }) => chapterSlug),
      ...lessons.map(({ lessonSlug }) => lessonSlug),
    ];

    expect(slugs).toStrictEqual(
      expect.arrayContaining([open.org.slug, open.course.slug, open.chapter.slug, kept?.slug]),
    );

    expect(slugs).not.toContain(removed.org.slug);
    expect(slugs).not.toContain(removed.course.slug);
    expect(slugs).not.toContain(removed.chapter.slug);
    expect(slugs).not.toContain(lesson?.slug);
    expect(page).toMatchObject({ isListed: false, kind: "library" });
    expect(openPage).toMatchObject({ isListed: true, kind: "library" });
  });
});

describe(listSitemapBrands, () => {
  it("lists a company with nothing to learn yet, so a search for its name finds it", async () => {
    const { id, slug } = await organizationFixture({ kind: "brand" });
    await addAsWorkplace(id);

    const brands = await listedBrands();

    expect(brands.filter((brand) => brand.slug === slug)).toStrictEqual([{ language: "pt", slug }]);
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
