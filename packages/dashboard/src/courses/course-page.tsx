import { getBrandCourse } from "@zoonk/core/brands/courses/get-brand-course";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { type RouteProps } from "@zoonk/learner-web/i18n/route-props";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { DashboardChildPage, PendingTitle } from "../page/child-page";
import { readyOrMissing } from "../page/dashboard-answer";
import { RowsSkeleton } from "../page/rows-skeleton";
import { SubscribeInvite } from "../page/subscribe-invite";
import { CourseScreen } from "./course-screen";

type Props = Pick<RouteProps<"courseId">, "params">;

async function Course({ params }: Props) {
  const { courseId } = await params;

  const [{ course, subscribed }, { person }] = await Promise.all([
    getBrandCourse({ courseId }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return (
    <CourseScreen canEdit={subscribed} saved={course}>
      {!subscribed && <SubscribeInvite isOwner={person.role === "owner"} reason="edit" />}
    </CourseScreen>
  );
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

/** One course as its team keeps it, for `/dashboard/courses/[courseId]`. */
export function CoursePage(props: Props) {
  return (
    <Suspense fallback={<CourseSkeleton />}>
      <Course {...props} />
    </Suspense>
  );
}
