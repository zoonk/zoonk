import { LessonWriting } from "@/components/lesson-writing";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { checkPreviewAnswerAction } from "@/lib/dashboard/preview-actions";
import { readVisitedCourse } from "@/lib/visited-course";
import { getTeamFirstLesson } from "@zoonk/core/brands/academy/first-lesson";
import { getLessonPreview } from "@zoonk/core/brands/courses/lesson-preview";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { LessonPreview } from "@zoonk/editor/preview/lesson-preview";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/courses/[courseSlug]/try">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Preview") };
}

async function Try({ params }: Pick<Props, "params">) {
  const [{ course, site }, { courseSlug }, locale] = await Promise.all([
    readVisitedCourse(params),
    params,
    getAppLocale(),
  ]);

  const courseHref = `/courses/${courseSlug}`;

  const lesson =
    course && isPrivateSite(site) ? await getTeamFirstLesson({ courseId: course.id }) : null;

  if (course && lesson?.status === "writing") {
    return (
      <LessonWriting
        backHref={courseHref}
        courseId={course.id}
        name={course.lessons[0] ?? course.title}
        site={site}
        startedAt={lesson.startedAt}
      />
    );
  }

  if (lesson?.status !== "ready") {
    return redirect({ href: courseHref, locale });
  }

  const { preview } = readyOrMissing(await getLessonPreview({ lessonId: lesson.lessonId }));

  return <LessonPreview check={checkPreviewAnswerAction} exitHref={courseHref} preview={preview} />;
}

/** Someone on the team plays a course's first lesson before the academy is live, and nothing is saved. */
export default function TryCoursePage({ params }: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Try params={params} />
    </Suspense>
  );
}
