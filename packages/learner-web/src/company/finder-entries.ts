import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { type CompanyCourse, type CourseLesson } from "@zoonk/core/brands/lessons/company-course";
import { isCourse, listCourseLessons } from "@zoonk/core/brands/lessons/course-lessons";
import { type LessonWords, type SaidInLesson } from "./read-lesson-words";

export type FinderEntry = {
  about: string[];
  id: string;
  said: SaidInLesson;
  title: string;
  topicId: string | null;
} & (
  | { course: BrandCourse; kind: "zoonk" }
  /** `lesson` is one inside the course. Without it, it's the course, or a lesson by itself. */
  | { course: CompanyCourse; kind: "company"; lesson: CourseLesson | null }
);

const NOTHING_SAID: SaidInLesson = { code: [], lines: [], words: [] };

/** What someone looks through: each course, each lesson in one, and each lesson by itself. */
export function toFinderEntries({
  courses,
  lessons,
  words,
}: {
  courses: readonly BrandCourse[];
  lessons: readonly CompanyCourse[];
  /** What each lesson's screens say, by its id. */
  words: LessonWords;
}): FinderEntry[] {
  return [
    ...lessons.flatMap((course): FinderEntry[] => {
      const { id, line, needs, product, title, topicId } = course;
      const inside = listCourseLessons(course);
      const shared = { course, kind: "company" as const, topicId };

      const whole: FinderEntry = {
        ...shared,
        about: [product.name, line ?? "", needs ?? ""],
        id,
        lesson: null,
        said: isCourse(course)
          ? { ...NOTHING_SAID, lines: [line, needs].filter((said) => said !== null) }
          : (words.get(inside[0]?.id ?? "") ?? NOTHING_SAID),
        title,
      };

      return isCourse(course)
        ? [
            whole,
            ...inside.map((lesson) => ({
              ...shared,
              about: [product.name, title],
              // A lesson can be in two courses, and a search finds it in both.
              id: `${id}/${lesson.id}`,
              lesson,
              said: words.get(lesson.id) ?? NOTHING_SAID,
              title: lesson.title,
            })),
          ]
        : [whole];
    }),
    ...courses.map((course) => ({
      about: [course.product.name, course.line],
      course,
      id: course.id,
      kind: "zoonk" as const,
      said: NOTHING_SAID,
      title: course.title,
      topicId: course.topicId,
    })),
  ];
}
