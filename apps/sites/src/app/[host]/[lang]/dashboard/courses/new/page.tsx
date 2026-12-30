import { CourseBox } from "@/components/dashboard/courses/course-box";
import { StartCourseRow } from "@/components/dashboard/courses/start-course";
import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function NewCourse() {
  const { person, subscribed } = await getBrandDashboard().then(readyOrMissing);

  return subscribed ? (
    <div className="flex flex-col gap-4">
      <CourseBox />
      <ListGroup>
        <StartCourseRow />
      </ListGroup>
    </div>
  ) : (
    <SubscribeInvite isMain isOwner={person.role === "owner"} reason="edit" />
  );
}

/** A course only the company's own people take. What visitors see starts at New lesson. */
export default async function NewCoursePage() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/lessons", label: t("Lessons") }}
      className="gap-10"
      measure="column"
      title={t("New course for your team")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <NewCourse />
      </Suspense>
    </DashboardChildPage>
  );
}
