import { getBrandLesson } from "@zoonk/core/brands/courses/get-brand-lesson";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { type RouteProps } from "@zoonk/learner-web/i18n/route-props";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { DashboardChildPage, PendingTitle } from "../page/child-page";
import { readyOrMissing } from "../page/dashboard-answer";
import { RowsSkeleton } from "../page/rows-skeleton";
import { SubscribeInvite } from "../page/subscribe-invite";
import { BeingWritten } from "./being-written";
import { LessonActions } from "./lesson-actions";
import { LessonEditor } from "./lesson-editor";

type Props = Pick<RouteProps<"courseId" | "lessonId">, "params">;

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
      {isBeingWritten ? (
        <BeingWritten />
      ) : (
        <LessonEditor canEdit={subscribed} courseId={courseId} lesson={lesson} />
      )}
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

/** One lesson, all of it open to change, for `/dashboard/courses/[courseId]/[lessonId]`. */
export function LessonPage(props: Props) {
  return (
    <Suspense fallback={<LessonSkeleton />}>
      <Lesson {...props} />
    </Suspense>
  );
}
