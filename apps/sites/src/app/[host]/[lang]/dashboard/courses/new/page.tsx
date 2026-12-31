import { NewCourse } from "@/components/dashboard/courses/new-course";
import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { NoProducts } from "@/components/dashboard/products/no-products";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing, toSearchText } from "@/lib/dashboard-answer";
import { getNewLesson } from "@zoonk/core/brands/lesson-drafts/get-new-lesson";
import { listTeamProducts } from "@zoonk/core/brands/products/team-products";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses/new">;

const TEAM = "team";

async function Course({ searchParams }: Pick<Props, "searchParams">) {
  const [query, { person, subscribed }, { page }] = await Promise.all([
    searchParams,
    getBrandDashboard().then(readyOrMissing),
    getNewLesson().then(readyOrMissing),
  ]);

  if (!subscribed) {
    return <SubscribeInvite isMain isOwner={person.role === "owner"} reason="edit" />;
  }

  const isForTeam = toSearchText(query.for) === TEAM;

  // A course for everyone is about a product, so the first one comes first.
  if (!isForTeam && page.products.length === 0) {
    const { language, names } = await listTeamProducts().then(readyOrMissing);
    return <NoProducts language={language} names={names} />;
  }

  return (
    <NewCourse
      language={page.language}
      products={page.products}
      startsFor={isForTeam ? "team" : "everyone"}
    />
  );
}

export default async function NewCoursePage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/courses", label: t("Courses") }}
      className="gap-10"
      measure="column"
      title={t("New course")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Course searchParams={searchParams} />
      </Suspense>
    </DashboardChildPage>
  );
}
