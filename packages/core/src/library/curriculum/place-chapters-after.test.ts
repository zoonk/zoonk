import { db } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { describe, expect, it, vi } from "vitest";
import { collectCourseContentTags } from "../../cache/revalidate-course-content";
import { placeChaptersAfter } from "./place-chapters-after";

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

    const placements = await db.query.courseChapters.findMany({
      columns: { chapterId: true },
      orderBy: { position: "asc" },
      where: { courseId: course.id },
    });

    expect(placements.map((placement) => placement.chapterId)).toStrictEqual(
      [greetings, sounds, lodging, problems, checkout].map((chapter) => chapter?.id),
    );
  });

  it("asks Main to read the course again only when its order changed", async () => {
    vi.stubEnv("ZOONK_APP", "api");

    try {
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
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
