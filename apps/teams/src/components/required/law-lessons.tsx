import { LessonRows } from "@/components/courses/lesson-rows";
import { getLawLessonPath } from "@/lib/required-paths";
import { type OurLesson } from "@zoonk/core/teams/try/our-lessons";

/** Every lesson of a law's course as we wrote it, to read before anybody gets it. The last is its questions. */
export function LawLessons({
  cardId,
  company,
  lessons,
}: {
  cardId: string;
  company: string;
  lessons: readonly OurLesson[];
}) {
  return (
    <LessonRows
      lessons={lessons.map(({ id, minutes, title }, index) => ({
        href: id && getLawLessonPath({ cardId, company, place: index + 1 }),
        minutes,
        title,
      }))}
    />
  );
}
