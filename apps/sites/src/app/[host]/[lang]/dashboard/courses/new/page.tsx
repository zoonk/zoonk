import { CourseBox } from "@/components/dashboard/courses/course-box";
import { OwnAIRow } from "@/components/dashboard/courses/own-ai-row";
import { PeopleAskFor } from "@/components/dashboard/courses/people-ask-for";
import { StartCourseRow } from "@/components/dashboard/courses/start-course";
import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { listBrandProblems } from "@zoonk/core/brands/problems/list-brand-problems";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

const PROBLEMS_SHOWN = 5;

async function NewCourse() {
  const [{ person, subscribed }, { problems }] = await Promise.all([
    getBrandDashboard().then(readyOrMissing),
    listBrandProblems({ waiting: true }).then(readyOrMissing),
  ]);

  return (
    <>
      {subscribed ? (
        <div className="flex flex-col gap-4">
          <CourseBox />
          <ListGroup>
            <OwnAIRow />
            <StartCourseRow />
          </ListGroup>
        </div>
      ) : (
        <SubscribeInvite isMain isOwner={person.role === "owner"} reason="edit" />
      )}
      <PeopleAskFor problems={problems.slice(0, PROBLEMS_SHOWN)} />
    </>
  );
}

export default async function NewCoursePage() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/courses", label: t("Courses") }}
      className="gap-10"
      measure="column"
      title={t("New course")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <NewCourse />
      </Suspense>
    </DashboardChildPage>
  );
}
