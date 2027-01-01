import { getPageLessonTitle } from "@zoonk/core/brands/lessons/course-lessons";
import { type PageLesson } from "@zoonk/core/brands/lessons/get-company-lesson";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { CompanyLessonPlayer } from "./company-lesson-player";
import { LessonReading } from "./lesson-reading";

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
          course={course}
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
