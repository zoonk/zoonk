import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { ListPages } from "@/components/dashboard/list-pages";
import { NothingAsked } from "@/components/dashboard/nothing-asked";
import { ProblemRow } from "@/components/dashboard/problem-row";
import { TicketsLink } from "@/components/dashboard/tickets-link";
import { readyOrMissing, toPageNumber } from "@/lib/dashboard-answer";
import { listBrandProblems } from "@zoonk/core/brands/problems/list-brand-problems";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/problems">;

async function Problems({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;

  const [t, { most, page, pages, problems }, { person }] = await Promise.all([
    getExtracted(),
    listBrandProblems({ page: toPageNumber(query.page) }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  if (problems.length === 0) {
    return <NothingAsked canManage={person.role !== "member"} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <ListGroup>
        {problems.map((problem) => (
          <ProblemRow key={problem.id} most={problems.length > 1 ? most : null} problem={problem} />
        ))}
      </ListGroup>
      <ListPages
        label={t({
          description:
            "[asked-questions] What people sent a company from its page, as a page of its dashboard.",
          id: "askedQuestions",
          message: "Questions",
        })}
        page={page}
        pages={pages}
        toHref={(number) => `/dashboard/problems?page=${number}`}
      />
    </div>
  );
}

export default async function ProblemsPage({ searchParams }: Props) {
  const t = await getExtracted();

  const title = t({
    description:
      "[asked-questions] What people sent a company from its page, as a page of its dashboard.",
    id: "askedQuestions",
    message: "Questions",
  });

  return (
    <Suspense
      fallback={
        <DashboardRootPage title={title}>
          <RowsSkeleton />
        </DashboardRootPage>
      }
    >
      <DashboardRootPage action={<TicketsLink />} title={title}>
        <Problems searchParams={searchParams} />
      </DashboardRootPage>
    </Suspense>
  );
}
