import { db } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { describe, expect, it, vi } from "vitest";
import { collectCourseContentTags } from "../../cache/revalidate-course-content";
import { openingCourseFixture } from "../../goals/_test-utils/opening-course";
import { placeChaptersAfter } from "./place-chapters-after";

async function readOrder(courseId: string): Promise<string[]> {
  const placements = await db.query.courseChapters.findMany({
    columns: { chapterId: true },
    orderBy: { position: "asc" },
    where: { courseId },
  });

  return placements.map((placement) => placement.chapterId);
}

describe(placeChaptersAfter, () => {
  it("keeps the order of chapters placed after the same one", async () => {
    const [course, ...chapters] = await Promise.all([
      courseFixture({ title: "Italiano" }),
      ...["Cumprimentos", "Hospedagem", "Pronúncia", "Problemas no quarto", "Check-out"].map(
        (title) => libraryChapterFixture({ title }),
      ),
    ]);

    await Promise.all(
      chapters.map((chapter, position) =>
        courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position }),
      ),
    );

    const [greetings, lodging, sounds, problems, checkout] = chapters;

    await placeChaptersAfter({
      courseId: course.id,
      level: "beginner",
      moves: [
        { afterChapterId: greetings?.id ?? "", chapterId: sounds?.id ?? "" },
        { afterChapterId: lodging?.id ?? "", chapterId: problems?.id ?? "" },
        { afterChapterId: lodging?.id ?? "", chapterId: checkout?.id ?? "" },
      ],
    });

    await expect(readOrder(course.id)).resolves.toStrictEqual(
      [greetings, sounds, lodging, problems, checkout].map((chapter) => chapter?.id),
    );
  });

  it("keeps a new chapter on its own side of where a learner past A1 starts", async () => {
    const pair = { language: "pt", targetLanguage: "it" };

    const { chapters, course } = await openingCourseFixture({
      ...pair,
      chapters: (["A1", "A1", "A1", "A2", "A2", "A2", "A1"] as const).map((cefrLevel) => ({
        cefrLevel,
      })),
      format: "language",
      title: `Italiano ${crypto.randomUUID()}`,
    });

    const [first, second, third, fourth, fifth, story, errand] = chapters.map(
      ({ chapter }) => chapter.id,
    );

    await placeChaptersAfter({
      courseId: course.id,
      level: "beginner",
      moves: [
        { afterChapterId: first ?? "", chapterId: story ?? "" },
        { afterChapterId: fifth ?? "", chapterId: errand ?? "" },
      ],
    });

    await expect(readOrder(course.id)).resolves.toStrictEqual([
      first,
      second,
      third,
      errand,
      fourth,
      story,
      fifth,
    ]);
  });

  it("asks Main to read the course again only when its order changed", async () => {
    vi.stubEnv("ZOONK_APP", "api");

    const [course, ...chapters] = await Promise.all([
      courseFixture(),
      libraryChapterFixture(),
      libraryChapterFixture(),
      libraryChapterFixture(),
    ]);

    await Promise.all(
      chapters.map((chapter, position) =>
        courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position }),
      ),
    );

    const [first, second, third] = chapters;

    const place = (moves: { afterChapterId: string; chapterId: string }[]) =>
      collectCourseContentTags(() =>
        placeChaptersAfter({ courseId: course.id, level: "beginner", moves }),
      );

    const kept = await place([{ afterChapterId: first?.id ?? "", chapterId: second?.id ?? "" }]);
    const moved = await place([{ afterChapterId: first?.id ?? "", chapterId: third?.id ?? "" }]);

    expect(kept.tags).toStrictEqual([]);
    expect(moved.tags).toStrictEqual([`course-curriculum:${course.id}`]);
  });
});
