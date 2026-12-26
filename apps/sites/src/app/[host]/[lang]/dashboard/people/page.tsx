import { CountedPeople } from "@/components/dashboard/counted-people";
import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { ExportPeople } from "@/components/dashboard/export-people";
import { ListPages } from "@/components/dashboard/list-pages";
import { NoPeople } from "@/components/dashboard/no-people";
import { PeopleRows } from "@/components/dashboard/people-list";
import { PeopleViews } from "@/components/dashboard/people-views";
import { readyOrMissing, toPageNumber, toSearchText } from "@/lib/dashboard-answer";
import { PEOPLE_VIEWS, listBrandPeople } from "@zoonk/core/brands/people/list-brand-people";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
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

async function People({ searchParams }: Pick<Props, "searchParams">) {
  const [t, list, { person }] = await Promise.all([
    getExtracted(),
    readPeople({ searchParams }),
    getBrandDashboard().then(readyOrMissing),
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

  if (counts.everyone === 0) {
    return <NoPeople unnamed={unnamed} />;
  }

  return (
    <PageTabsGroup>
      <PeopleViews counts={counts} view={view} />
      <PeopleRows people={people} />
      <ListPages
        label={t("People")}
        page={page}
        pages={pages}
        toHref={(number) => `/dashboard/people?show=${view}&page=${number}`}
      />
      {unnamed > 0 && view === "everyone" && page === pages && (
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
