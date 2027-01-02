import { CompanyRootPage } from "@/components/app/company-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { Everyone } from "@/components/people/everyone";
import { pickFirstTeams } from "@/components/people/first-teams";
import { HeldInvitations } from "@/components/people/held-invitations";
import { LinkOpen } from "@/components/people/link-open";
import { PeopleBar } from "@/components/people/people-bar";
import { MovingList } from "@/components/people/people-lists";
import { PeopleSearch } from "@/components/people/people-search";
import { PeopleSkeleton } from "@/components/people/people-skeleton";
import { PickedBar } from "@/components/people/picked-bar";
import { PickingProvider, StopPicking } from "@/components/people/picking";
import { PlanWaits } from "@/components/people/plan-waits";
import { TeamCards } from "@/components/people/team-cards";
import { WaitingCard } from "@/components/people/waiting-card";
import { LeftRows } from "@/components/people/who-left";
import { getOffer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { LINK_PARAM } from "@/lib/link-paths";
import { getMyPlace } from "@/lib/my-company";
import {
  getGroups,
  getHeldInvitations,
  getPeople,
  getWaitingPeople,
  getWhoLeft,
} from "@/lib/reads";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getPeopleLists } from "@zoonk/core/teams/joining/import-people";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { type Metadata } from "next";
import { getExtracted, getFormatter } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people">;

/** Everybody fits on the screen up to here, so there's nothing to search. */
const FEW = 24;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ id: "coworkers", message: "People" }) };
}

async function readPeople({ params, searchParams }: Props) {
  const [{ address }, query] = await Promise.all([
    getMyPlace({ params, place: "people" }),
    searchParams,
  ]);

  const search = typeof query.search === "string" && query.search ? query.search : undefined;

  const [people, lists] = await Promise.all([
    getPeople({ company: address, search }),
    getPeopleLists({ company: address }),
  ]);

  return { address, lists: readyOrMissing(lists), people, search };
}

const readWhatWaits = ({ company, params }: Pick<Props, "params"> & { company: string }) =>
  Promise.all([getWaitingPeople(company), getOffer(params)]);

/** What waits for whoever runs it, a person before a bill. */
async function WhatWaits(props: Pick<Props, "params"> & { company: string }) {
  const { company } = props;
  const [waiting, offer] = await readWhatWaits(props);

  return waiting.length > 0 ? (
    <WaitingCard company={company} people={waiting} />
  ) : (
    <PlanWaits company={company} offer={offer} />
  );
}

/** Whoever left is only here for somebody who looks for them. */
async function LeftFound({ company, search }: { company: string; search: string }) {
  const [t, { people, today }] = await Promise.all([
    getExtracted(),
    getWhoLeft({ company, search }),
  ]);

  return (
    people.length > 0 && (
      <PageSection>
        <PageSectionTitle className="text-muted-foreground">
          {t({ description: "Title over whoever left a company.", message: "Left" })}
        </PageSectionTitle>
        <LeftRows company={company} people={people} today={today} />
      </PageSection>
    )
  );
}

async function People(props: Props) {
  const [t, format, { address }, query] = await Promise.all([
    getExtracted(),
    getFormatter(),
    getMyPlace({ params: props.params, place: "people" }),
    props.searchParams,
  ]);

  if (query.teams === "all") {
    return <TeamCards company={address} isAll teams={await getGroups(address)} />;
  }

  const [{ lists, people: found, search }, groups, held] = await Promise.all([
    readPeople(props),
    getGroups(address),
    getHeldInvitations(address),
  ]);

  const { next, people, total } = found;

  return (
    <>
      {lists.map(({ state, ...list }) =>
        state === "added" ? null : <MovingList key={list.id} list={{ ...list, state }} />,
      )}
      <WhatWaits company={address} params={props.params} />
      {query[LINK_PARAM] && <LinkOpen isQuiet={false} />}
      <HeldInvitations company={address} {...held} />
      {!search && <TeamCards company={address} {...pickFirstTeams(groups)} />}
      <PageSection className="gap-4">
        <PageSectionHeader>
          <span className="flex items-baseline gap-2">
            <PageSectionTitle className="text-base">
              {t({ description: "Title over all the people at a company.", message: "Everyone" })}
            </PageSectionTitle>
            <PageSectionDetail>{format.number(total)}</PageSectionDetail>
          </span>
          <StopPicking />
          {(total > FEW || search) && (
            <PeopleSearch byEmail path={getCompanyPath(address, "/people")} search={search ?? ""} />
          )}
        </PageSectionHeader>
        {people.length > 0 ? (
          <Everyone company={address} key={search} next={next} people={people} search={search} />
        ) : (
          <p className="text-muted-foreground text-sm">{t("Nobody by that name")}</p>
        )}
      </PageSection>
      {search && <LeftFound company={address} search={search} />}
      <PickedBar company={address} teams={groups.map(({ id, name }) => ({ id, name }))} />
    </>
  );
}

/** With the list and never before it: whichever came first would hold back the other. */
async function Bar(props: Props) {
  const { address, lists, people } = await readPeople(props);
  const [waiting, offer] = await readWhatWaits({ company: address, params: props.params });
  const list = lists.find(({ added, state }) => added > 0 && state === "added");

  return (
    <PeopleBar
      company={address}
      hasSeveral={people.total > 1}
      isWaitedFor={waiting.length + offer.waiting > 0}
      list={list ?? null}
      openedOn={people.openedOn}
      today={people.today}
    />
  );
}

// copied-on-purpose: Next reads a page's title and first look from its own file.
export default async function PeoplePage({ params, searchParams }: Props) {
  const t = await getExtracted();
  const title = t({ id: "coworkers", message: "People" });

  return (
    <Suspense
      fallback={
        <CompanyRootPage title={title}>
          <PeopleSkeleton />
        </CompanyRootPage>
      }
    >
      {/* Whoever is picked stays while the list is searched, which is the same visit. */}
      <FreshVisit>
        <PickingProvider>
          <CompanyRootPage
            action={<Bar params={params} searchParams={searchParams} />}
            title={title}
          >
            <People params={params} searchParams={searchParams} />
          </CompanyRootPage>
        </PickingProvider>
      </FreshVisit>
    </Suspense>
  );
}
