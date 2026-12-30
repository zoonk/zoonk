import { CourseScreen } from "@/components/dashboard/courses/course-screen";
import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandCourse } from "@zoonk/core/brands/courses/get-brand-course";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses/[courseId]">;

async function Course({ params }: Props) {
  const { courseId } = await params;

  const [{ course, subscribed }, { company, person }] = await Promise.all([
    getBrandCourse({ courseId }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return (
    <CourseScreen canEdit={subscribed} color={company.color} saved={course}>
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

export default function CoursePage(props: Props) {
  return (
    <Suspense fallback={<CourseSkeleton />}>
      <Course {...props} />
    </Suspense>
  );
}
