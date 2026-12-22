import { CourseBox } from "@/components/dashboard/courses/course-box";
import { PeopleAskFor } from "@/components/dashboard/courses/people-ask-for";
import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { listBrandProblems } from "@zoonk/core/brands/problems/list-brand-problems";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

const PROBLEMS_SHOWN = 5;

async function NewCourse() {
  const [{ page, role, subscribed }, { waiting }] = await Promise.all([
    getBrandPage().then(readyOrMissing),
    listBrandProblems().then(readyOrMissing),
  ]);

  return (
    <>
      {subscribed ? (
        <CourseBox example={page?.example ?? ""} />
      ) : (
        <SubscribeInvite isMain isOwner={role === "owner"} reason="edit" />
      )}
      <PeopleAskFor problems={waiting.problems.slice(0, PROBLEMS_SHOWN)} />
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
