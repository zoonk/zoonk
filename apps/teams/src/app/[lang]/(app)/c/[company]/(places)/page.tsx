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
import { TeamCards } from "@/components/people/team-cards";
import { getDayOne, getDaysAhead, getQueue } from "@/lib/home-reads";
import { isServerNew } from "@/lib/is-server-new";
import { getMyPlace } from "@/lib/my-company";
import { getMyCourses } from "@/lib/my-learning";
import { runsCompany } from "@/lib/places";
import { getGroups } from "@/lib/reads";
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

  return { title: t("Home") };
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

  const isFirstVisit = dayOne && !ready && entries.length === 0;

  return (
    <>
      <HomeQueue
        also={ready ? [ready] : undefined}
        company={address}
        empty={
          isFirstVisit ? (
            <FirstVisit company={address} lawsTitle={await getLawsTitle()} need={dayOne.need} />
          ) : (
            <HomeNeed company={address} />
          )
        }
        entries={entries}
        ground={ground}
        onlyLearns={false}
        today={mine.today}
      />
      {!isFirstVisit && <HomeDays company={address} {...ahead} />}
    </>
  );
}

/** Nothing waits: whoever writes says what the team needs, and whoever only leads finds their people. */
async function Rest({ company: { address, role } }: { company: MyCompany }) {
  return role === "writes" ? (
    <HomeNeed company={address} />
  ) : (
    <TeamCards canAdd={false} company={address} isAll teams={await getGroups(address)} />
  );
}

async function Works({ company }: { company: MyCompany }) {
  const { address, isClosed, leads, role } = company;
  const ground = getColor(company);
  const onlyLearns = role === "learns" && !leads;

  const [{ entries, mine }, ahead, courses] = await Promise.all([
    getQueue(address),
    leads && !isClosed ? getDaysAhead(address) : null,
    onlyLearns ? getMyCourses(address).then(readyOrMissing) : null,
  ]);

  const { finished, month, today } = mine;

  return (
    <>
      {isClosed && <ClosedHome company={company} />}
      <div className="flex flex-col-reverse gap-10 lg:flex-col">
        {month && <HomeMonth month={month} today={today} />}
        <HomeQueue
          company={address}
          empty={(role === "writes" || leads) && !isClosed && <Rest company={company} />}
          entries={entries}
          // In somebody's first month, its road has what they finished.
          finished={onlyLearns && !month ? finished : undefined}
          ground={ground}
          onlyLearns={onlyLearns}
          today={today}
        />
      </div>
      {ahead && <HomeDays company={address} {...ahead} />}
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
    <CompanyRootPage hasTitle={false} title={t("Home")}>
      <Suspense fallback={<HomeSkeleton />}>
        <Home params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
