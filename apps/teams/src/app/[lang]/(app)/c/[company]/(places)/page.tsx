import { CompanyRootPage } from "@/components/app/company-page";
import { PrefetchTurns } from "@/components/app/prefetch-turns";
import { DayOne } from "@/components/company/day-one";
import { NewPeopleToMe } from "@/components/path/new-people";
import { QuestionsRow } from "@/components/required/questions-row";
import { Home } from "@/components/results/home";
import { ClosedToday } from "@/components/today/closed-today";
import { MyToday, MyTodayAfterHome } from "@/components/today/my-today";
import { NowOwnsRow } from "@/components/today/now-owns-row";
import { StillRightRows } from "@/components/today/still-right-rows";
import { TeamStillHas, readTeamStillHas } from "@/components/today/team-still-has";
import { getOffer } from "@/lib/billing";
import { isServerNew } from "@/lib/is-server-new";
import { getMyPlace } from "@/lib/my-company";
import { runsCompany } from "@/lib/places";
import { missing } from "@/lib/ready-or-missing";
import {
  getDayOne,
  getHome,
  getNewPeopleToMe,
  getQuestionsToMe,
  getToKeepRight,
  getToday,
} from "@/lib/today-reads";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { getFirstName } from "@zoonk/utils/first-name";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "[app-home] The first page of a company's app.", message: "Home" }),
  };
}

/** One read for the page and the tab's name: whichever came first would hold back the other. */
async function readDay(params: Props["params"]) {
  const company = await getMyPlace({ params, place: "home" });
  const { address, isClosed } = company;
  const runs = runsCompany(company) && !isClosed;
  const day = runs ? await getDayOne(address) : null;

  if (day) {
    return { company, day, home: null, mine: null };
  }

  const [home, mine] = await Promise.all([runs ? getHome(address) : null, getToday(address)]);
  return { company, day, home, mine };
}

async function Title({ params }: Pick<Props, "params">) {
  const [t, { company, mine }] = await Promise.all([getExtracted(), readDay(params)]);

  return mine?.status === "ready" && mine.data.month?.isFirstDay
    ? t({
        description: "Title of a new person's page, on their first day at a company.",
        message: "Welcome, {name}",
        values: { name: getFirstName(company.personName) },
      })
    : t({ description: "[app-home] The first page of a company's app.", message: "Home" });
}

async function Today({ params }: Pick<Props, "params">) {
  await readDay(params);

  return (
    <PrefetchTurns goesFirst isServerNew={isServerNew()}>
      <WhatToDo params={params} />
    </PrefetchTurns>
  );
}

/** Each is a row of its own over what the company gave them. */
async function hasRowsAbove(params: Props["params"]): Promise<boolean> {
  const { company } = await params;

  const [team, newPeople, { questions }, toKeepRight] = await Promise.all([
    readTeamStillHas(params),
    getNewPeopleToMe(company),
    getQuestionsToMe(company),
    getToKeepRight(company),
  ]);

  return (
    team !== null ||
    (newPeople.status === "ready" && newPeople.data.rows.length > 0) ||
    questions.some(({ answer }) => !answer) ||
    toKeepRight.length > 0
  );
}

async function WhatToDo({ params }: Pick<Props, "params">) {
  const { company, day, home, mine } = await readDay(params);

  if (day) {
    return <DayOne company={company} day={day} offer={await getOffer(params)} />;
  }

  if (mine?.status !== "ready" || (home && home.status !== "ready")) {
    return missing();
  }

  const { address, isClosed, name } = company;

  if (isClosed) {
    return (
      <>
        <ClosedToday company={company} />
        <MyTodayAfterHome company={address} {...mine.data} />
      </>
    );
  }

  if (!home) {
    return (
      <MyToday
        company={address}
        companyName={name}
        hasMore={await hasRowsAbove(params)}
        {...mine.data}
      />
    );
  }

  const { decisions } = home.data;

  // A course their people still have is one row, with their own part of it on the same one.
  const own = new Map(
    mine.data.open.flatMap((item) =>
      decisions.some((row) => row.kind === "due" && row.id === item.trainingId)
        ? [[item.trainingId, item] as const]
        : [],
    ),
  );

  return (
    <>
      <Home company={address} own={own} {...home.data} />
      <MyTodayAfterHome
        company={address}
        {...mine.data}
        open={mine.data.open.filter((item) => own.get(item.trainingId) !== item)}
      />
    </>
  );
}

/**
 * One `Suspense` for the title and the rows: React shows what arrives second 300 ms after the first,
 * and on most days the title is the word already there.
 */
export default async function TodayPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <CompanyRootPage
          title={t({
            description: "[app-home] The first page of a company's app.",
            message: "Home",
          })}
        >
          <RowsSkeleton />
        </CompanyRootPage>
      }
    >
      <CompanyRootPage title={<Title params={params} />}>
        <NowOwnsRow params={params} />
        <QuestionsRow params={params} />
        <NewPeopleToMe params={params} />
        <StillRightRows params={params} />
        <TeamStillHas params={params} />
        <Today params={params} />
      </CompanyRootPage>
    </Suspense>
  );
}
