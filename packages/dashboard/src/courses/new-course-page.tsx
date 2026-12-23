import { listBrandProblems } from "@zoonk/core/brands/problems/list-brand-problems";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { DashboardChildPage } from "../page/child-page";
import { readyOrMissing } from "../page/dashboard-answer";
import { RowsSkeleton } from "../page/rows-skeleton";
import { SubscribeInvite } from "../page/subscribe-invite";
import { CourseBox } from "./course-box";
import { OwnAIRow } from "./own-ai-row";
import { PeopleAskFor } from "./people-ask-for";
import { StartCourseRow } from "./start-course";

const PROBLEMS_SHOWN = 5;

async function NewCourse() {
  const [{ person, subscribed }, { waiting }] = await Promise.all([
    getBrandDashboard().then(readyOrMissing),
    listBrandProblems().then(readyOrMissing),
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
      <PeopleAskFor problems={waiting.problems.slice(0, PROBLEMS_SHOWN)} />
    </>
  );
}

/** The ways to a new course, for `/dashboard/courses/new`. */
export async function NewCoursePage() {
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
