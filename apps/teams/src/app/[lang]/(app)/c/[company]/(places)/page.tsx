import { CompanyRootPage } from "@/components/app/company-page";
import { PrefetchTurns } from "@/components/app/prefetch-turns";
import { ClosedHome } from "@/components/home/closed-home";
import { FirstVisit } from "@/components/home/first-visit";
import { HomeDays } from "@/components/home/home-days";
import { HomeMonth } from "@/components/home/home-month";
import { HomeNeed } from "@/components/home/home-need";
import { HomeQueue } from "@/components/home/home-queue";
import { HomeSkeleton } from "@/components/home/home-skeleton";
import { readReadyItem } from "@/components/home/ready-item";
import { SavedLessons, TakeOne } from "@/components/home/take-one";
import { TeamGrid } from "@/components/home/team-grid";
import { getDayOne, getDaysAhead, getMyTeam, getQueue } from "@/lib/home-reads";
import { isServerNew } from "@/lib/is-server-new";
import { getMyPlace } from "@/lib/my-company";
import { getMyCourses } from "@/lib/my-learning";
import { runsCompany } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getLawsTitle } from "@/lib/required-words";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { type Ground } from "@zoonk/learn/_components/ground";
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

const getColor = ({ color }: MyCompany): Ground => (color ? { company: color } : "neutral");

/** Whoever runs it: what waits, and the days ahead. Until they gave somebody something, only the first visit. */
async function Runs({ company }: { company: MyCompany }) {
  const { address } = company;
  const ground = getColor(company);

  const [{ entries, mine }, dayOne, ahead] = await Promise.all([
    getQueue(address),
    getDayOne(address),
    getDaysAhead(address),
  ]);

  const ready =
    dayOne?.ready && (await readReadyItem({ company: address, ground, ready: dayOne.ready }));

  if (dayOne && !ready && entries.length === 0) {
    return <FirstVisit company={address} lawsTitle={await getLawsTitle()} need={dayOne.need} />;
  }

  return (
    <>
      {ready || entries.length > 0 ? (
        <HomeQueue
          also={ready ? [ready] : undefined}
          company={address}
          entries={entries}
          ground={ground}
          today={mine.today}
        />
      ) : (
        <HomeNeed company={address} />
      )}
      <HomeDays company={address} {...ahead} />
    </>
  );
}

async function Works({ company }: { company: MyCompany }) {
  const { address, isClosed, leads, role } = company;
  const ground = getColor(company);
  const onlyLearns = role === "learns" && !leads;

  const [{ entries, mine }, team, courses] = await Promise.all([
    getQueue(address),
    leads && !isClosed ? getMyTeam(address) : null,
    onlyLearns ? getMyCourses(address).then(readyOrMissing) : null,
  ]);

  const { finished, month, today } = mine;
  const shown = onlyLearns ? finished : [];

  return (
    <>
      {isClosed && <ClosedHome company={company} />}
      <div className="flex flex-col-reverse gap-10 lg:flex-col">
        {month && <HomeMonth month={month} today={today} />}
        {entries.length + shown.length > 0 && (
          <HomeQueue
            company={address}
            entries={entries}
            finished={shown}
            ground={ground}
            today={today}
          />
        )}
      </div>
      {role === "writes" && !isClosed && entries.length === 0 && <HomeNeed company={address} />}
      {team && <TeamGrid company={address} {...team} />}
      {courses && (
        <>
          <TakeOne company={address} ground={ground} open={courses.open} />
          <SavedLessons company={address} ground={ground} saved={courses.saved} />
        </>
      )}
    </>
  );
}

async function Home({ params }: Pick<Props, "params">) {
  const company = await getMyPlace({ params, place: "home" });

  return (
    <PrefetchTurns goesFirst isServerNew={isServerNew()}>
      {runsCompany(company) && !company.isClosed ? (
        <Runs company={company} />
      ) : (
        <Works company={company} />
      )}
    </PrefetchTurns>
  );
}

export default async function HomePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      hasTitle={false}
      title={t({ description: "[app-home] The first page of a company's app.", message: "Home" })}
    >
      <Suspense fallback={<HomeSkeleton />}>
        <Home params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
