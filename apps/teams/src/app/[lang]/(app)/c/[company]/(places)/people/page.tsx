import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { FreshVisit } from "@/components/app/fresh-visit";
import { AddPeopleLink } from "@/components/people/add-people-link";
import { HeldInvitations } from "@/components/people/held-invitations";
import { LinkOpen } from "@/components/people/link-open";
import { ListRowsSkeleton } from "@/components/people/list-rows-skeleton";
import { MovingList, UndoList } from "@/components/people/people-lists";
import { PeopleSearch } from "@/components/people/people-search";
import { PeopleTabs } from "@/components/people/people-tabs";
import { PersonRows } from "@/components/people/person-rows";
import { PickedBar } from "@/components/people/picked-bar";
import { PickButton, PickingProvider } from "@/components/people/picking";
import { PlanWaitsRow } from "@/components/people/plan-waits-row";
import { SamePeople } from "@/components/people/same-people";
import { WaitingRow } from "@/components/people/waiting-row";
import { WhoLeft } from "@/components/people/who-left";
import { getOffer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import {
  getGroups,
  getHeldInvitations,
  getPeople,
  getSamePeople,
  getWaitingPeople,
  getWhoLeft,
} from "@/lib/reads";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { LINK_PARAM } from "@/lib/send-paths";
import { getPeopleLists } from "@zoonk/core/teams/joining/import-people";
import { PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { UsersIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people">;

/** Everybody fits on the screen up to here, so there's nothing to search. */
const FEW = 12;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ id: "coworkers", message: "People" }) };
}

function toText(value: string[] | string | undefined): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function Tools({ company, search, total }: { company: string; search?: string; total: number }) {
  return total > 1 || search ? (
    <div className="flex items-center gap-3">
      {(total > FEW || search) && <PeopleSearch company={company} search={search ?? ""} />}
      {total > 1 && <PickButton />}
    </div>
  ) : null;
}

async function People({ params, searchParams }: Props) {
  const [t, { address }, query] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "people" }),
    searchParams,
  ]);

  const search = toText(query.search);
  const after = toText(query.after);

  const [{ next, people, total }, groups, waiting, lists, offer, left, held, same] =
    await Promise.all([
      getPeople({ after, company: address, search }),
      getGroups(address),
      getWaitingPeople(address),
      getPeopleLists({ company: address }),
      getOffer(params),
      getWhoLeft({ company: address, search }),
      getHeldInvitations(address),
      search || after ? [] : getSamePeople({ company: address }),
    ]);

  const more = new URLSearchParams({ ...(search && { search }), ...(next && { after: next }) });
  const ours = readyOrMissing(lists);
  const latest = ours.find(({ added, state }) => added > 0 && state === "added");

  return (
    // Whoever is picked stays while the list is searched and turned, which are the same visit.
    <FreshVisit>
      <PickingProvider>
        <PageTabsGroup>
          <PeopleTabs company={address} current="people" people={total} teams={groups.length} />
          <div className="flex flex-col gap-6">
            {ours.map(({ state, ...list }) =>
              state === "added" ? null : <MovingList key={list.id} list={{ ...list, state }} />,
            )}
            {waiting.length > 0 && <WaitingRow company={address} people={waiting} />}
            {query[LINK_PARAM] && <LinkOpen isQuiet={waiting.length > 0} />}
            <HeldInvitations company={address} {...held} />
            <PlanWaitsRow company={address} offer={offer} />
            <SamePeople company={address} pairs={same} />
            <Tools company={address} search={search} total={total} />
            {people.length > 0 && <PersonRows company={address} people={people} />}
            {people.length === 0 && !(search && left.people.length > 0) && (
              <EmptyPlace
                icon={UsersIcon}
                title={search ? t("Nobody by that name") : t("Nobody here yet")}
              />
            )}
            {next && (
              <LearnLink
                className={buttonVariants({ className: "self-start", variant: "outline" })}
                href={`${getCompanyPath(address, "/people")}?${more}`}
              >
                {t({
                  description: "[navigation-action] Leads to the next people of a long list.",
                  message: "Next",
                })}
              </LearnLink>
            )}
            {!after && <WhoLeft company={address} search={search} {...left} />}
            {latest && !search && <UndoList company={address} list={latest} />}
          </div>
        </PageTabsGroup>
        <PickedBar company={address} teams={groups} />
      </PickingProvider>
    </FreshVisit>
  );
}

/** With the list and never before it: whichever came first would hold back the other. */
async function Add({ params, searchParams }: Props) {
  const [{ address }, { after, search }] = await Promise.all([
    getMyPlace({ params, place: "people" }),
    searchParams,
  ]);

  await getPeople({ after: toText(after), company: address, search: toText(search) });
  return <AddPeopleLink company={address} />;
}

// copied-on-purpose: Next reads a page's title and first look from its own file.
export default async function PeoplePage({ params, searchParams }: Props) {
  const t = await getExtracted();
  const title = t({ id: "coworkers", message: "People" });

  return (
    <Suspense
      fallback={
        <CompanyRootPage title={title}>
          <ListRowsSkeleton />
        </CompanyRootPage>
      }
    >
      <CompanyRootPage action={<Add params={params} searchParams={searchParams} />} title={title}>
        <People params={params} searchParams={searchParams} />
      </CompanyRootPage>
    </Suspense>
  );
}
