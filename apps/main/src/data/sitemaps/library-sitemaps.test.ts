import sitemap from "@/app/sitemap";
import { db, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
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

async function homeChapter() {
  const org = await organizationFixture({ kind: "brand" });

  const course = await courseFixture({ isPublished: true, language: "pt", organizationId: org.id });

  const chapter = await libraryChapterFixture({ homeCourseId: course.id, language: "pt" });
  return { chapter, course, org };
}

/** A lesson placed in its home chapter, written or still only a name. */
async function placedLesson({
  chapterId,
  contentStatus,
  position = 0,
}: {
  chapterId: string;
  contentStatus: "completed" | "pending";
  position?: number;
}) {
  const lesson = await libraryLessonFixture({ contentStatus, homeChapterId: chapterId });
  await chapterLessonFixture({ chapterId, lessonId: lesson.id, position });
  return lesson;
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

/** The addresses of a company's page in the main sitemap, in every language. */
async function brandPaths(slug: string) {
  const entries = await sitemap();
  const paths = entries.map(({ url }) => new URL(url).pathname);
  return paths.filter((path) => path.endsWith(`/b/${slug}`));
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
      [removed, open].map(({ chapter }) =>
        placedLesson({ chapterId: chapter.id, contentStatus: "completed" }),
      ),
    );

    await db.insert(tables.brandSites).values(
      [
        { org: removed.org, removedAt: new Date() },
        { org: open.org, removedAt: null },
      ].map(({ org, removedAt }) => ({ organizationId: org.id, previewKey: org.id, removedAt })),
    );

    await Promise.all([removed, open].map(({ org }) => addAsWorkplace(org.id)));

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
    await expect(brandPaths(open.org.slug)).resolves.toStrictEqual([`/pt/b/${open.org.slug}`]);
    await expect(brandPaths(removed.org.slug)).resolves.toStrictEqual([]);

    expect(page).toMatchObject({ isListed: false, kind: "library" });
    expect(openPage).toMatchObject({ isListed: true, kind: "library" });
  });
});

describe(sitemap, () => {
  it("lists a company with nothing to learn yet, so a search for its name finds it", async () => {
    const { id, slug } = await organizationFixture({ kind: "brand" });
    await addAsWorkplace(id);

    await expect(brandPaths(slug)).resolves.toStrictEqual([`/pt/b/${slug}`]);
  });
});

describe("lessons nobody has asked for yet", () => {
  it("stay out of the sitemaps, and so does a chapter with only those", async () => {
    const [{ chapter: names }, { chapter: mixed }] = await Promise.all([
      homeChapter(),
      homeChapter(),
    ]);

    const [name, written, next] = await Promise.all([
      placedLesson({ chapterId: names.id, contentStatus: "pending" }),
      placedLesson({ chapterId: mixed.id, contentStatus: "completed" }),
      placedLesson({ chapterId: mixed.id, contentStatus: "pending", position: 1 }),
    ]);

    const [chapters, lessons] = await Promise.all([listedChapters(), listedLessons()]);
    const chapterSlugs = chapters.map(({ chapterSlug }) => chapterSlug);
    const lessonSlugs = lessons.map(({ lessonSlug }) => lessonSlug);

    expect(chapterSlugs).toContain(mixed.slug);
    expect(chapterSlugs).not.toContain(names.slug);
    expect(lessonSlugs).toContain(written.slug);
    expect(lessonSlugs).not.toContain(name.slug);
    expect(lessonSlugs).not.toContain(next.slug);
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
