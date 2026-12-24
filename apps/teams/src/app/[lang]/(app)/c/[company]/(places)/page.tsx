
import { CompanyRootPage } from "@/components/app/company-page";
import { DayOne } from "@/components/company/day-one";
import { NewPeopleToMe } from "@/components/path/new-people";
import { QuestionsRow } from "@/components/required/questions-row";
import { Home } from "@/components/results/home";
import { ClosedToday } from "@/components/today/closed-today";
import { MyToday, MyTodayAfterHome } from "@/components/today/my-today";
import { StillRightRows } from "@/components/today/still-right-rows";
import { getOffer } from "@/lib/billing";
import { getFirstName } from "@/lib/first-name";
import { getHome } from "@/lib/lead-reads";
import { getMyPlace } from "@/lib/my-company";
import { getToday } from "@/lib/my-learning";
import { hasSettings } from "@/lib/places";
import { getDayOne } from "@/lib/reads";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Today") };
}

/** All of the page, so its title comes with the rest of it: whichever part came first would hold back the other. */
async function readDay(params: Props["params"]) {
  const company = await getMyPlace({ params, place: "today" });
  const { address, isClosed, role } = company;
  const day = hasSettings(company) && !isClosed ? await getDayOne(address) : null;

  if (day) {
    return { company, day, home: null, mine: null };
  }

  const runs = (role === "runs" || role === "owns") && !isClosed;
  const [home, mine] = await Promise.all([runs ? getHome(address) : null, getToday(address)]);
  return { company, day, home, mine };
}

/** Somebody's own first day says welcome. After that, this is Today. */
async function Title({ params }: Pick<Props, "params">) {
  const [t, { company, mine }] = await Promise.all([getExtracted(), readDay(params)]);

  return mine?.status === "ready" && mine.data.month?.isFirstDay
    ? t({
        description: "Title of a new person's page, on their first day at a company.",
        message: "Welcome, {name}",
        values: { name: getFirstName(company.personName) },
      })
    : t("Today");
}

/**
 * A new company's first day, then what waits for whoever runs it, and what was given to them after that, like
 * everybody's. A closed one says so first.
 */
async function Today({ params }: Pick<Props, "params">) {
  const { company, day, home, mine } = await readDay(params);

  if (day) {
    return <DayOne company={company} day={day} offer={await getOffer(params)} />;
  }

  if (mine?.status !== "ready" || (home && home.status !== "ready")) {
    notFound();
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
    return <MyToday company={address} companyName={name} {...mine.data} />;
  }

  return (
    <>
      <Home company={address} {...home.data} />
      <MyTodayAfterHome company={address} {...mine.data} />
    </>
  );
}

export default async function TodayPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      title={
        <Suspense fallback={t("Today")}>
          <Title params={params} />
        </Suspense>
      }
    >
      <Suspense fallback={<RowsSkeleton />}>
        <QuestionsRow params={params} />
        <NewPeopleToMe params={params} />
        <StillRightRows params={params} />
        <Today params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
