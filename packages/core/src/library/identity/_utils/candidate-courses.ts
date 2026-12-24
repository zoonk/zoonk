import "server-only";
import { prisma, related } from "@zoonk/db";

type ChapterCourses = {
  courses: { course: { title: string } | null }[];
  homeCourse: { title: string } | null;
};

/** A chapter with the titles of the courses that hold it, for `listChapterCourses`. */
export function withCourseTitles() {
  return prisma.orm.public.Chapter.fragment((chapters) =>
    chapters
      .include("courses", (placements) =>
        placements
          .orderBy((placement) => placement.createdAt.asc())
          .select("courseId")
          .include("course", (course) => course.select("title")),
      )
      .include("homeCourse", (course) => course.select("title")),
  );
}

function unique(titles: readonly (string | undefined)[]): string[] {
  return [...new Set(titles.filter((title): title is string => Boolean(title)))];
}

export function listChapterCourses(chapter: ChapterCourses): string[] {
  return unique([
    chapter.homeCourse?.title,
    ...chapter.courses.map((placement) => related(placement.course).title),
  ]);
}

export function listChaptersCourses(item: {
  chapters: { chapter: ChapterCourses | null }[];
}): string[] {
  return unique(item.chapters.flatMap((entry) => listChapterCourses(related(entry.chapter))));
}
