import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { NothingAsked } from "@/components/dashboard/nothing-asked";
import { ProblemGroup } from "@/components/dashboard/problem-group";
import { TicketsLink } from "@/components/dashboard/tickets-link";
import { listBrandProblems } from "@zoonk/core/brands/problems/list-brand-problems";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { countAsks } from "@zoonk/dashboard/page/asked-count";
import { readyOrMissing, toPageNumber } from "@zoonk/dashboard/page/dashboard-answer";
import { RowsSkeleton } from "@zoonk/dashboard/page/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/problems">;

function toHref(pages: { answered: number; waiting: number }) {
  return `/dashboard/problems?${new URLSearchParams({
    answered: String(pages.answered),
    waiting: String(pages.waiting),
  })}`;
}

async function Problems({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;

  const [t, { answered, waiting }, { person }] = await Promise.all([
    getExtracted(),
    listBrandProblems({
      answeredPage: toPageNumber(query.answered),
      waitingPage: toPageNumber(query.waiting),
    }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const problems = [...waiting.problems, ...answered.problems];

  if (problems.length === 0) {
    return <NothingAsked canManage={person.role !== "member"} />;
  }

  const most =
    problems.length > 1 ? Math.max(...problems.map((problem) => countAsks(problem))) : null;

  const pages = { answered: answered.page, waiting: waiting.page };

  return (
    <>
      <ProblemGroup
        most={most}
        list={waiting}
        title={t("Needs a lesson")}
        toHref={(page) => toHref({ ...pages, waiting: page })}
        waiting
      />
      <ProblemGroup
        most={most}
        list={answered}
        title={t("Has a lesson")}
        toHref={(page) => toHref({ ...pages, answered: page })}
      />
    </>
  );
}

export default async function ProblemsPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardRootPage
      action={
        <Suspense fallback={null}>
          <TicketsLink />
        </Suspense>
      }
      className="gap-10"
      title={t("Problems")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Problems searchParams={searchParams} />
      </Suspense>
    </DashboardRootPage>
  );
}
