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
import { type BrandDashboard, getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { listClaimedJobs } from "@zoonk/core/people/proof/company-answers";
import { listCompanyPeople } from "@zoonk/core/people/public/list-people";
import { PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/people">;

async function readPeople({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;
  const view = PEOPLE_VIEWS.find((name) => name === query.show) ?? "everyone";

  return readyOrMissing(await listBrandPeople({ page: toPageNumber(query.page), view }));
}

/** Only an owner or an admin answers for the company, so the rest of the team has no such view. */
async function readWorkHere(company: BrandDashboard["company"]) {
  const [claimed, onPage] = await Promise.all([
    listClaimedJobs(),
    listCompanyPeople({ brandSlug: company.slug }),
  ]);

  return claimed.status === "ready" ? { jobs: claimed.jobs, onPage } : null;
}

async function People({ searchParams }: Pick<Props, "searchParams">) {
  const [t, list, { company, person }, { show }] = await Promise.all([
    getExtracted(),
    readPeople({ searchParams }),
    getBrandDashboard().then(readyOrMissing),
    searchParams,
  ]);

  const workHere = await readWorkHere(company);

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

  // Somebody who proved a job with their work email is in both lists until the company answers.
  const tellers = workHere
    ? new Set([...workHere.jobs, ...workHere.onPage].map(({ username }) => username)).size
    : null;

  const hasLearners = counts.everyone > 0 || unnamed > 0;

  if (counts.everyone === 0 && !tellers) {
    return <NoPeople unnamed={unnamed} />;
  }

  if (workHere && tellers && (show === WORK_HERE || !hasLearners)) {
    return (
      <PageTabsGroup>
        <PeopleViews counts={counts} unnamed={unnamed} view={WORK_HERE} workHere={tellers} />
        <div className="flex flex-col gap-10">
          <ClaimedJobs jobs={workHere.jobs} />
          <PeopleOnPage people={workHere.onPage} />
        </div>
      </PageTabsGroup>
    );
  }

  return (
    <PageTabsGroup>
      <PeopleViews counts={counts} unnamed={unnamed} view={view} workHere={tellers} />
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

  return (
    <DashboardRootPage
      action={
        <Suspense fallback={null}>
          <PeopleAction searchParams={searchParams} />
        </Suspense>
      }
      title={t("People")}
    >
      <Suspense fallback={<RowsSkeleton lead />}>
        <People searchParams={searchParams} />
      </Suspense>
    </DashboardRootPage>
  );
}
