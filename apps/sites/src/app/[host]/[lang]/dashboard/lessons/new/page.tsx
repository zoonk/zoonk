import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { NewLesson } from "@/components/dashboard/lessons/new-lesson";
import { NoProducts } from "@/components/dashboard/products/no-products";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing, toSearchText } from "@/lib/dashboard-answer";
import { listPageLessons } from "@zoonk/core/brands/lesson-drafts/list-page-lessons";
import { getBrandProblem } from "@zoonk/core/brands/problems/get-brand-problem";
import { listTeamProducts } from "@zoonk/core/brands/products/team-products";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/lessons/new">;

/** What people asked that someone pressed “Make it” on, unless it's gone since. */
async function readAsked(problemId: string | undefined) {
  const answer = problemId ? await getBrandProblem({ problemId }) : null;

  return answer?.status === "ready" ? { id: answer.problem.id, title: answer.problem.title } : null;
}

async function New({ searchParams }: Pick<Props, "searchParams">) {
  const [query, t, { canAdd, page }, { person, subscribed }] = await Promise.all([
    searchParams,
    getExtracted(),
    listPageLessons().then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  if (!canAdd) {
    return (
      <DashboardChildPage
        back={{ href: "/dashboard/lessons", label: t("Lessons") }}
        measure="column"
        title={t("New lesson")}
      >
        <SubscribeInvite isMain isOwner={person.role === "owner"} reason="edit" />
      </DashboardChildPage>
    );
  }

  // A lesson is about a product, so the first one comes first.
  if (page.products.length === 0) {
    const { language, names } = await listTeamProducts().then(readyOrMissing);

    return (
      <DashboardChildPage
        back={{ href: "/dashboard/lessons", label: t("Lessons") }}
        measure="column"
        title={t("New lesson")}
      >
        <NoProducts language={language} names={names} />
      </DashboardChildPage>
    );
  }

  return (
    <NewLesson
      asked={await readAsked(toSearchText(query.problem))}
      isFree={!subscribed}
      language={page.language}
      products={page.products}
    />
  );
}

export default async function NewLessonPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <DashboardChildPage
          back={{ href: "/dashboard/lessons", label: t("Lessons") }}
          measure="column"
          title={t("What should people get from it?")}
        >
          <RowsSkeleton />
        </DashboardChildPage>
      }
    >
      <New searchParams={searchParams} />
    </Suspense>
  );
}
