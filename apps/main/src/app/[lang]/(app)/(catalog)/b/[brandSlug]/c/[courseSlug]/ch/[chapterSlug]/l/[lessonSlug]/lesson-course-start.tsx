import { PlanLine } from "@/components/catalog/catalog-hero";
import { CourseContinueLink, CourseGoalSwitch } from "@/components/catalog/course-progress";
import { StartBlock } from "@/components/public/public-start";
import { StartFreeNote } from "@/components/public/start-free-note";
import { StartPlanLink } from "@/components/public/start-plan-link";
import { type LibraryLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

/** A learner whose plan already follows the course sees what its page says to them, never a new plan. */
export async function LessonCourseStart({
  className,
  route,
}: {
  className?: string;
  route: LibraryLessonRoute;
}) {
  const { chapter, course, lesson, number } = route;
  const t = await getExtracted();
  const startChapterId = number > 1 ? chapter.id : null;
  // Unique in the document, which may keep a visited lesson's page beside this one.
  const titleId = `lesson-course-${lesson.id}`;

  return (
    <section aria-labelledby={titleId} className={cn("max-w-column flex flex-col", className)}>
      <h2 className="text-section" id={titleId}>
        <CourseGoalSwitch
          continueLink={t("Your plan follows this course")}
          courseId={course.id}
          startLinks={t("Keep going with {course}", { course: course.title })}
        />
      </h2>

      <CourseGoalSwitch
        continueLink={null}
        courseId={course.id}
        startLinks={<PlanLine start={startChapterId ? "chapter" : "known"} />}
      />

      <StartBlock note={<StartFreeNote pricing />}>
        <CourseGoalSwitch
          continueLink={<CourseContinueLink courseId={course.id} secondary />}
          courseId={course.id}
          startLinks={<StartPlanLink chapterId={startChapterId} courseId={course.id} secondary />}
        />
      </StartBlock>
    </section>
  );
}
