import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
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
