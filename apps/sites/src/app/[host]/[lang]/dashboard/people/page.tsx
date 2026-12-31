import { ClaimedJobs } from "@/components/dashboard/claimed-jobs";
import { CountedPeople } from "@/components/dashboard/counted-people";
import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { ExportPeople } from "@/components/dashboard/export-people";
import { ListPages } from "@/components/dashboard/list-pages";
import { NoPeople } from "@/components/dashboard/no-people";
import { PeopleRows } from "@/components/dashboard/people-list";
import { PeopleOnPage } from "@/components/dashboard/people-on-page";
import { PeopleViews } from "@/components/dashboard/people-views";
import { WORK_HERE } from "@/components/dashboard/work-here";
import { readyOrMissing, toPageNumber, toSearchText } from "@/lib/dashboard-answer";
import { PEOPLE_VIEWS, listBrandPeople } from "@zoonk/core/brands/people/list-brand-people";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { listPeopleAtWork } from "@zoonk/core/people/proof/company-answers";
import { PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/people">;

async function readPeople({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;
  const view = PEOPLE_VIEWS.find((name) => name === query.show) ?? "everyone";

  return readyOrMissing(await listBrandPeople({ page: toPageNumber(query.page), view }));
}

/** Only an owner or an admin answers for the company, so the rest of the team has no such view. */
async function readWorkHere({ searchParams }: Pick<Props, "searchParams">) {
  const { page } = await searchParams;
  const workHere = await listPeopleAtWork({ page: toPageNumber(page) });
  return workHere.status === "ready" ? workHere : null;
}

async function People({ searchParams }: Pick<Props, "searchParams">) {
  const [t, list, workHere, { person }, { show }] = await Promise.all([
    getExtracted(),
    readPeople({ searchParams }),
    readWorkHere({ searchParams }),
    getBrandDashboard().then(readyOrMissing),
    searchParams,
  ]);

  if (list.status === "counted") {
    return (
      <CountedPeople
        isOwner={person.role === "owner"}
        problems={list.problems}
        recentLearners={list.recentLearners}
      />
    );
  }

  const { counts, page, pages, people, unnamed, view } = list;

  const hasLearners = counts.everyone > 0 || unnamed > 0;

  if (counts.everyone === 0 && !workHere?.count) {
    return <NoPeople unnamed={unnamed} />;
  }

  if (workHere?.count && (show === WORK_HERE || !hasLearners)) {
    return (
      <PageTabsGroup>
        <PeopleViews counts={counts} unnamed={unnamed} view={WORK_HERE} workHere={workHere.count} />
        <div className="flex flex-col gap-10">
          {workHere.page === 1 && <ClaimedJobs jobs={workHere.jobs} />}
          <PeopleOnPage people={workHere.onPage} />
        </div>
        <ListPages
          label={t("People")}
          page={workHere.page}
          pages={workHere.pages}
          toHref={(number) => `/dashboard/people?show=${WORK_HERE}&page=${number}`}
        />
      </PageTabsGroup>
    );
  }

  return (
    <PageTabsGroup>
      <PeopleViews
        counts={counts}
        unnamed={unnamed}
        view={view}
        workHere={workHere?.count ?? null}
      />
      {counts.everyone > 0 ? <PeopleRows people={people} /> : <NoPeople unnamed={unnamed} />}
      <ListPages
        label={t("People")}
        page={page}
        pages={pages}
        toHref={(number) => `/dashboard/people?show=${view}&page=${number}`}
      />
      {counts.everyone > 0 && unnamed > 0 && view === "everyone" && page === pages && (
        <p className="text-muted-foreground text-sm">
          {t(
            "{count, plural, one {# more person hasn’t shared their name} other {# more people haven’t shared their names}}",
            { count: unnamed },
          )}
        </p>
      )}
    </PageTabsGroup>
  );
}

/** Admins take the whole list with them; there is nothing to take before anyone is on it. */
async function PeopleAction({ searchParams }: Pick<Props, "searchParams">) {
  const [query, list, { person }] = await Promise.all([
    searchParams,
    readPeople({ searchParams }),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const canExport = person.role !== "member" && list.status === "ready" && list.counts.everyone > 0;

  return canExport ? <ExportPeople file={toSearchText(query.file)} /> : null;
}

export default async function PeoplePage({ searchParams }: Props) {
  const t = await getExtracted();
  const title = t("People");

  return (
    <Suspense
      fallback={
        <DashboardRootPage title={title}>
          <RowsSkeleton lead />
        </DashboardRootPage>
      }
    >
      <DashboardRootPage action={<PeopleAction searchParams={searchParams} />} title={title}>
        <People searchParams={searchParams} />
      </DashboardRootPage>
    </Suspense>
  );
}
