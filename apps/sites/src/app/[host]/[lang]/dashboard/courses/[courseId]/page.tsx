import { CourseScreen } from "@/components/dashboard/courses/course-screen";
import { WriteLessons } from "@/components/dashboard/courses/write-lessons";
import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandCourse } from "@zoonk/core/brands/courses/get-brand-course";
import { getCourseWriting } from "@zoonk/core/brands/draft-asks/get-course-writing";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses/[courseId]">;

async function Course({ params }: Props) {
  const { courseId } = await params;

  const [{ course, subscribed }, { company, person }] = await Promise.all([
    getBrandCourse({ courseId }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const lessons = course.chapters.flatMap((chapter) => chapter.lessons);

  // A lesson by itself is its own page, and nobody meets the course it's in.
  if (course.onPage?.isLive && lessons[0] && lessons.length === 1) {
    return redirect({ href: `/dashboard/lessons/${lessons[0].id}`, locale: await getAppLocale() });
  }

  return (
    <CourseScreen address={company.address} canEdit={subscribed} saved={course}>
      {!subscribed && <SubscribeInvite isOwner={person.role === "owner"} reason="edit" />}
      {subscribed && course.onPage && (
        <Suspense>
          <LessonsToWrite courseId={course.id} />
        </Suspense>
      )}
    </CourseScreen>
  );
}

async function LessonsToWrite({ courseId }: { courseId: string }) {
  const { lessons } = await getCourseWriting({ courseId }).then(readyOrMissing);
  return <WriteLessons courseId={courseId} lessons={lessons} />;
}

async function CourseSkeleton() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/courses", label: t("Courses") }}
      className="gap-10"
      measure="column"
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </DashboardChildPage>
  );
}

export default function CoursePage(props: Props) {
  return (
    <Suspense fallback={<CourseSkeleton />}>
      <Course {...props} />
    </Suspense>
  );
}
