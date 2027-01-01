import { LeftSchool } from "@/components/app/left-school";
import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { FamilyAwayBar, FamilyAwayLink, FamilyDay } from "@/components/family/family-day";
import { getKindPicture } from "@/components/look/kind-stickers";
import { ON_COVER_CLASS, SchoolCover } from "@/components/look/school-cover";
import { ContractView, ContractViewSkeleton } from "@/components/settings/contract-view";
import { isYoung } from "@/components/student-app/student-ages";
import { StudentToday } from "@/components/student-app/student-today";
import { ColleagueToday } from "@/components/today/colleague-today";
import { hasFirstDay } from "@/components/today/first-day";
import { LeaderToday } from "@/components/today/leaders/leader-today";
import { leadsSchool } from "@/components/today/leaders/leads-school";
import { readOwnDay } from "@/components/today/read-own-day";
import { TeacherToday } from "@/components/today/teacher-today";
import { AddSchoolsLink, readTown } from "@/components/town/town-day";
import { canAddSchools, onlySeesMoney } from "@/lib/can-open";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { getSchoolBill } from "@zoonk/core/schools/billing/get-bill";
import { getToday } from "@zoonk/core/schools/day/get-day";
import { getSchoolContract } from "@zoonk/core/schools/plans/get-contract";
import { getTestsLeft } from "@zoonk/core/schools/rounds/get-round";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { getTownStart } from "@zoonk/core/schools/town/get-town";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { CalendarDaysIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Today") };
}

/** A town's office adds schools. Its first ones are picked on this very page. */
async function AddSchools({ at }: { at: "bar" | "title" }) {
  const current = await getCurrentSchool();

  const start =
    current && canAddSchools(current.areas) ? await getTownStart(current.school.id) : null;

  return (
    start?.status === "ready" &&
    start.data.hasSchools &&
    start.data.confirmed === "yes" && <AddSchoolsLink at={at} />
  );
}

/** Only someone with classes has a week to look at. On a phone it's beside the glass. */
async function WeekLink({ at }: { at: "bar" | "title" }) {
  const [t, today] = await Promise.all([getExtracted(), getToday()]);

  if (today.status !== "ready" || !today.data.hasClasses) {
    return null;
  }

  const words = t({ description: "A teacher's classes of one week.", message: "Week" });

  return at === "bar" ? (
    <LearnLink
      aria-label={words}
      className={buttonVariants({ size: "icon-bar", variant: "ghost" })}
      href="/week"
    >
      <CalendarDaysIcon aria-hidden="true" className="size-5" />
    </LearnLink>
  ) : (
    <LearnLink className={buttonVariants({ size: "lg", variant: "outline" })} href="/week">
      <CalendarDaysIcon aria-hidden="true" data-icon="inline-start" />
      {words}
    </LearnLink>
  );
}

/** A parent who doesn't also work at a school. */
async function isOnlyFamily(): Promise<boolean> {
  const mine = await getMySchools();

  return mine !== null && mine.kind !== "student" && mine.schools.some(({ isFamily }) => isFamily)
    ? !mine.schools.some(({ roles }) => roles.length > 0)
    : false;
}

/** On a phone it's the bar at the bottom. */
async function AwayLink() {
  return (await isOnlyFamily()) && <FamilyAwayLink />;
}

/** Somebody's own children go to one of their schools. */
async function hasFamily(): Promise<boolean> {
  const mine = await getMySchools();

  return mine?.schools.some(({ isFamily }) => isFamily) ?? false;
}

/**
 * Whoever only pays lands on the bill, where they have nothing else here. A child who doesn't read yet only hears it, so
 * their picture starts at the top.
 */
async function TodayTitle() {
  const [t, current, me] = await Promise.all([getExtracted(), getCurrentSchool(), getMyName()]);

  if (me?.isStudent && isYoung(me.age)) {
    return <span className="sr-only">{t("Today")}</span>;
  }

  return current && onlySeesMoney(current.areas) && !(await hasFamily()) ? (
    <PlanWords />
  ) : (
    t("Today")
  );
}

async function PlanWords() {
  const t = await getExtracted();
  return t({ description: "[billing] What a school pays for and how much.", message: "Plan" });
}

async function Today() {
  const mine = await getMySchools();

  if (mine?.kind === "student") {
    return <StudentToday />;
  }

  if (await isOnlyFamily()) {
    return (
      <>
        <FamilyDay isOnly />
        <FamilyAwayBar />
      </>
    );
  }

  const [current, isParent] = await Promise.all([getCurrentSchool(), hasFamily()]);

  // Their own child comes before what the school pays.
  if (isParent && current && onlySeesMoney(current.areas)) {
    return (
      <div className="flex flex-col gap-12">
        <FamilyDay isOnly={false} />
        <PageSection>
          <PageSectionTitle>
            <PlanWords />
          </PageSectionTitle>
          <StaffToday mine={mine} />
        </PageSection>
      </div>
    );
  }

  // Whoever only answers beside a teacher alone has no class there, and nothing else to see.
  if (current?.school.kind === "solo" && !current.areas.classes) {
    return (
      <div className="flex flex-col gap-12">
        <ColleagueToday answers={current.areas.asks !== undefined} schoolId={current.school.id} />
        {isParent && <FamilyDay isOnly={false} />}
      </div>
    );
  }

  // A teacher's own children come under their day, from whichever school they go to.
  return (
    <div className="flex flex-col gap-12">
      <StaffToday mine={mine} />
      {isParent && <FamilyDay isOnly={false} />}
    </div>
  );
}

/** Tests of the school's or its town's that some class still has to take, for whoever gives them. */
async function readTestsLeft(current: CurrentSchool | null) {
  const answer =
    current?.areas.rounds && current.school.kind === "school"
      ? await getTestsLeft(current.school.id)
      : null;

  return answer?.status === "ready" && answer.data.tests.length > 0 ? answer.data : null;
}

/** What the school pays, for whoever has nothing else to do here. */
async function PlanToday({ schoolId }: { schoolId: string }) {
  const [contract, bill] = await Promise.all([
    getSchoolContract({ schoolId }),
    getSchoolBill({ schoolId }),
  ]);

  return contract.status === "ready" ? (
    <ContractView bill={bill} contract={contract.data} schoolId={schoolId} />
  ) : null;
}

async function StaffToday({ mine }: { mine: Awaited<ReturnType<typeof getMySchools>> }) {
  // Which school it is takes no trip of its own, so all that's read here leaves at once.
  const current = await getCurrentSchool();

  const [read, town, testsLeft] = await Promise.all([
    readOwnDay({ current, mine }),
    readTown(current),
    readTestsLeft(current),
  ]);

  if (!mine) {
    return <SignInGate next="/today" />;
  }

  if (!current || !read) {
    return <NoSchool />;
  }

  if (onlySeesMoney(current.areas)) {
    return (
      <Suspense fallback={<ContractViewSkeleton />}>
        <PlanToday schoolId={current.school.id} />
      </Suspense>
    );
  }

  const { day, facts, own, steps } = read;
  const firstDay = facts && hasFirstDay(facts) ? facts : null;

  if (leadsSchool({ current, today: own.today })) {
    return (
      <div className="flex flex-col gap-10">
        <LeftSchool />
        <LeaderToday
          asOf={own.today.asOf}
          counts={own.counts}
          current={current}
          day={day}
          firstDay={firstDay}
          schools={own.schools}
          steps={steps}
          tests={testsLeft?.tests ?? []}
        />
      </div>
    );
  }

  return (
    <TeacherToday
      current={current}
      day={day}
      firstDay={firstDay}
      own={own}
      steps={steps}
      testsLeft={testsLeft}
      town={town}
    />
  );
}

/** Someone who was at one reads which it was, and anyone else that they aren't in any yet. */
async function NoSchool() {
  const [t, mine] = await Promise.all([getExtracted(), getMySchools()]);

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <>
            <EnterLink href={NEW_SCHOOL_PATH} size="lg">
              {t({
                description: "Starts setting up the person's own school.",
                message: "Add a school",
              })}
            </EnterLink>
            <LearnLink
              className={cn(buttonVariants({ size: "lg", variant: "outline" }), ON_COVER_CLASS)}
              href="/join"
            >
              {t("I have a code")}
            </LearnLink>
          </>
        }
        picture={getKindPicture("school")}
        title={
          mine?.left
            ? t("You’re not at {school} anymore.", { school: mine.left.name })
            : t("You’re not in a school yet")
        }
      />
    </CoverShelf>
  );
}

const SKELETON_STOPS = 4;

function TodaySkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <div className="flex gap-4 lg:gap-21">
        {Array.from({ length: SKELETON_STOPS }, (_, index) => (
          <Skeleton className="size-13 rounded-full lg:size-16" key={index} />
        ))}
      </div>
      <Skeleton className="-mx-(--page-gutter) h-38 rounded-none lg:mx-0 lg:h-56 lg:rounded-xl" />
    </div>
  );
}

export default async function TodayPage() {
  const t = await getExtracted();

  return (
    <SchoolRootPage
      action={
        <Suspense fallback={null}>
          <AddSchools at="title" />
          <WeekLink at="title" />
          <AwayLink />
        </Suspense>
      }
      barAction={
        <Suspense fallback={null}>
          <AddSchools at="bar" />
          <WeekLink at="bar" />
        </Suspense>
      }
      hidesTitleOnPhone
      title={
        <Suspense fallback={t("Today")}>
          <TodayTitle />
        </Suspense>
      }
    >
      <Suspense fallback={<TodaySkeleton />}>
        <Today />
      </Suspense>
    </SchoolRootPage>
  );
}
