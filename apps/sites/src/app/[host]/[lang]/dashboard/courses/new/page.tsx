import { CourseBox } from "@/components/dashboard/courses/course-box";
import {
  StartPageCourseRow,
  StartTeamCourseRow,
} from "@/components/dashboard/courses/start-course";
import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { NoProducts } from "@/components/dashboard/products/no-products";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing, toSearchText } from "@/lib/dashboard-answer";
import { getNewLesson } from "@zoonk/core/brands/lesson-drafts/get-new-lesson";
import { listTeamProducts } from "@zoonk/core/brands/products/team-products";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses/new">;

const TEAM = "team";

function NewTeamCourse() {
  return (
    <div className="flex flex-col gap-4">
      <CourseBox />
      <ListGroup>
        <StartTeamCourseRow />
      </ListGroup>
    </div>
  );
}

async function NewPageCourse() {
  const { page } = await getNewLesson().then(readyOrMissing);

  // A course is about a product, so the first one comes first.
  if (page.products.length === 0) {
    const { language, names } = await listTeamProducts().then(readyOrMissing);
    return <NoProducts language={language} names={names} />;
  }

  return (
    <ListGroup>
      <StartPageCourseRow language={page.language} products={page.products} />
    </ListGroup>
  );
}

async function NewCourse({ searchParams }: Pick<Props, "searchParams">) {
  const [query, t, { person, subscribed }] = await Promise.all([
    searchParams,
    getExtracted(),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const isTeams = toSearchText(query.for) === TEAM;

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/courses", label: t("Courses") }}
      className="gap-10"
      measure="column"
      title={isTeams ? t("New course for your team") : t("New course")}
    >
      {!subscribed && <SubscribeInvite isMain isOwner={person.role === "owner"} reason="edit" />}
      {subscribed && (isTeams ? <NewTeamCourse /> : <NewPageCourse />)}
    </DashboardChildPage>
  );
}

export default async function NewCoursePage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <DashboardChildPage
          back={{ href: "/dashboard/courses", label: t("Courses") }}
          measure="column"
          title={t("New course")}
        >
          <RowsSkeleton />
        </DashboardChildPage>
      }
    >
      <NewCourse searchParams={searchParams} />
    </Suspense>
  );
}
