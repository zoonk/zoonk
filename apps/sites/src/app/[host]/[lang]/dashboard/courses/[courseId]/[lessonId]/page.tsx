import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { BeingWritten } from "@/components/dashboard/lesson-editor/being-written";
import { LessonActions } from "@/components/dashboard/lesson-editor/lesson-actions";
import { LessonEditor } from "@/components/dashboard/lesson-editor/lesson-editor";
import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandLesson } from "@zoonk/core/brands/courses/get-brand-lesson";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses/[courseId]/[lessonId]">;

async function Lesson({ params }: Props) {
  const { courseId, lessonId } = await params;

  const [t, { lesson, subscribed }, { person }] = await Promise.all([
    getExtracted(),
    getBrandLesson({ lessonId }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const isUnwritten = lesson.screens.length === 0;
  const isBeingWritten = isUnwritten && lesson.writing === "running";

  return (
    <DashboardChildPage
      actions={
        <LessonActions
          canEdit={subscribed}
          courseHref={`/dashboard/courses/${courseId}`}
          isOnly={lesson.isOnlyOne}
          lesson={lesson}
        />
      }
      back={{ href: `/dashboard/courses/${courseId}`, label: lesson.course?.title ?? t("Courses") }}
      subtitle={
        isUnwritten &&
        !isBeingWritten &&
        t("Zoonk writes this lesson when the first person opens it, unless you write it here.")
      }
      title={lesson.title}
    >
      {!subscribed && <SubscribeInvite isOwner={person.role === "owner"} reason="edit" />}
      {isBeingWritten ? <BeingWritten /> : <LessonEditor canEdit={subscribed} lesson={lesson} />}
    </DashboardChildPage>
  );
}

async function LessonSkeleton() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/courses", label: t("Courses") }}
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </DashboardChildPage>
  );
}

export default function LessonPage(props: Props) {
  return (
    <Suspense fallback={<LessonSkeleton />}>
      <Lesson {...props} />
    </Suspense>
  );
}
