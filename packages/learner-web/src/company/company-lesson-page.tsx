import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { type PageLesson } from "@zoonk/core/brands/lessons/get-company-lesson";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { CompanyLessonPlayer } from "./company-lesson-player";
import { LessonReading } from "./lesson-reading";

/** A lesson of one course is named as its card is. */
export function getPageLessonTitle({
  course,
  lesson,
}: {
  course: Pick<CompanyCourse, "lessons" | "title">;
  lesson: { title: string };
}): string {
  return course.lessons.length > 1 ? lesson.title : course.title;
}

export function CompanyLessonPage({
  company,
  counts,
  home,
  page: { course, lesson: written, next, nextPicture },
}: Pick<React.ComponentProps<typeof CompanyLessonPlayer>, "company" | "counts" | "home"> & {
  page: Pick<PageLesson, "course" | "lesson" | "next" | "nextPicture">;
}) {
  const lesson = { ...written, title: getPageLessonTitle({ course, lesson: written }) };

  return (
    <DrawnMath content={lesson}>
      <div className="lesson-played">
        <CompanyLessonPlayer
          company={company}
          counts={counts}
          home={home}
          lesson={lesson}
          next={next}
          nextPicture={nextPicture}
        />
      </div>
      <LessonReading lesson={lesson} />
    </DrawnMath>
  );
}
