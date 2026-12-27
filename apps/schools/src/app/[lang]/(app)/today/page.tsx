import { LeftSchool } from "@/components/app/left-school";
import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { FamilyDay } from "@/components/family/family-day";
import { ContractRow } from "@/components/settings/contract-row";
import { StudentToday } from "@/components/student-app/student-today";
import { FirstDay, hasFirstDay } from "@/components/today/first-day";
import { MySteps } from "@/components/today/my-steps";
import { NewDay } from "@/components/today/new-day";
import { readWaiting, withOwnDay } from "@/components/today/read-waiting";
import { SchoolPicture } from "@/components/today/school-picture";
import { TeacherDay } from "@/components/today/teacher-day";
import { TownTests } from "@/components/today/town-tests";
import { TownSchools } from "@/components/town/town-schools";
import { showsPlanToday } from "@/lib/can-open";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { getToday } from "@zoonk/core/schools/day/get-day";
import { getTownTests } from "@zoonk/core/schools/rounds/town-tests";
import { getFirstDay } from "@zoonk/core/schools/schools/get-school-start";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { listNextPlans } from "@zoonk/core/schools/teaching/get-plan-list";
import { getPlanNews } from "@zoonk/core/schools/teaching/plan-news";
import { getTownSchools } from "@zoonk/core/schools/town/get-town";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { CalendarDaysIcon, SchoolIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Today") };
}

/** What's left to set up, for whoever sets this school up. */
async function readFirstDay(current: CurrentSchool | null) {
  if (!current) {
    return null;
  }

  const { areas, school } = current;
  // Once a plan is over nothing can be changed, and whoever could still hears of it.
  const answer = areas.settings ? await getFirstDay({ schoolId: school.id }) : null;
  return answer?.status === "ready" ? answer.data : null;
}

/** A town's schools and the tests they're taking. Whoever leads one school has theirs in Results, beside a full day. */
async function readTown(current: CurrentSchool | null) {
  if (current?.school.kind !== "network") {
    return null;
  }

  const { areas, school } = current;

  const [answer, tests] = await Promise.all([
    areas.classes ? getTownSchools(school.id) : null,
    areas.rounds ? getTownTests(school.id) : null,
  ]);

  const schools = answer?.status === "ready" && answer.data.schools.length > 0 ? answer.data : null;
  return schools || tests?.tests.length ? { schools, tests } : null;
}

function TownDay({ schools, tests }: NonNullable<Awaited<ReturnType<typeof readTown>>>) {
  return (
    <>
      {tests && <TownTests {...tests} />}
      {schools && <TownSchools town={schools} />}
    </>
  );
}

/** Only someone with classes has a week to look at. */
async function WeekLink() {
  const [t, today] = await Promise.all([getExtracted(), getToday()]);

  return (
    today.status === "ready" &&
    today.data.hasClasses && (
      <LearnLink className={buttonVariants({ size: "lg", variant: "outline" })} href="/week">
        <CalendarDaysIcon aria-hidden="true" data-icon="inline-start" />
        {t({ description: "A teacher's classes of one week.", message: "Week" })}
      </LearnLink>
    )
  );
}

async function Today() {
  const mine = await getMySchools();

  if (mine?.kind === "student") {
    return <StudentToday />;
  }

  const worksHere = mine?.schools.some(({ roles }) => roles.length > 0) ?? false;
  const hasFamily = mine?.schools.some(({ isFamily }) => isFamily) ?? false;

  if (hasFamily && !worksHere) {
    return <FamilyDay isOnly />;
  }

  // A teacher's own children come under their day, from whichever school they go to.
  return (
    <div className="flex flex-col gap-12">
      <StaffToday mine={mine} />
      {hasFamily && <FamilyDay isOnly={false} />}
    </div>
  );
}

/** A teacher's day, and what their classes could do next. */
async function readTeacher() {
  const answer = await getToday();
  const teaches = answer.status === "ready" && answer.data.hasClasses;

  const [nextPlans, news] = teaches
    ? await Promise.all([listNextPlans(), getPlanNews()])
    : [[], []];

  return { answer, news, nextPlans };
}

async function StaffToday({ mine }: { mine: Awaited<ReturnType<typeof getMySchools>> }) {
  // Which school it is takes no trip of its own, so all that's read here leaves at once.
  const current = await getCurrentSchool();

  const [{ answer, news, nextPlans }, facts, town, waiting] = await Promise.all([
    readTeacher(),
    readFirstDay(current),
    readTown(current),
    mine && readWaiting(mine),
  ]);

  if (answer.status !== "ready") {
    return <SignInGate next="/today" />;
  }

  if (!current || !waiting) {
    return <NoSchool />;
  }

  const firstDay = facts && hasFirstDay(facts) ? facts : null;

  const { counts, day, steps } = waiting;

  const schools = withOwnDay({
    goneHelper: facts?.needsHelperFor ?? null,
    ownClassIds: new Set(
      answer.data.meetings.flatMap(({ classId, roll }) => (roll ? [classId] : [])),
    ),
    schoolId: current.school.id,
    schools: waiting.schools,
  });

  const own = { news, nextPlans, schools, today: answer.data };

  const isNew = firstDay !== null && !answer.data.hasClasses;
  // Its own card says a plan is over to whoever can pick one.
  const showsPlan = showsPlanToday(current.areas) && !firstDay?.needsPlan;
  const hasPicture = day !== null && day.days.length > 0;
  const hasMore = [isNew, showsPlan, hasPicture, steps.length > 0, town !== null].includes(true);

  // Someone who teaches has their day first: a class is on now, and the rest can wait.
  return (
    <div className="flex flex-col gap-10">
      <LeftSchool />
      {/* What's kept shows at once, and what never is joins it a moment later. */}
      <Suspense fallback={<TeacherDay hasMore {...own} />}>
        <TeacherDay counts={counts} hasMore={hasMore} {...own} />
      </Suspense>
      {town && <TownDay {...town} />}
      <MySteps steps={steps} />
      {showsPlan && (
        <Suspense fallback={null}>
          <ListGroup>
            <ContractRow schoolId={current.school.id} />
          </ListGroup>
        </Suspense>
      )}
      {firstDay && <FirstDay facts={firstDay} schoolId={current.school.id} />}
      {day && <SchoolPicture day={day} />}
    </div>
  );
}

async function NoSchool() {
  const t = await getExtracted();

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SchoolIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("You’re not in a school yet")}</h2>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <LeftSchool />
        <LearnLink className={buttonVariants()} href={NEW_SCHOOL_PATH}>
          {t({
            description: "Starts setting up the person's own school.",
            message: "Add a school",
          })}
        </LearnLink>
        <LearnLink className={buttonVariants({ variant: "outline" })} href="/join">
          {t("I have a code")}
        </LearnLink>
      </EmptyContent>
    </Empty>
  );
}

function TodaySkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-10">
      <Skeleton className="h-56 rounded-2xl sm:h-40" />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-16 rounded-sm" />
        <Skeleton className="h-4 w-56 rounded-sm" />
        <Skeleton className="h-4 w-48 rounded-sm" />
      </div>
    </div>
  );
}

export default async function TodayPage() {
  const t = await getExtracted();

  return (
    <SchoolRootPage
      action={
        <Suspense fallback={null}>
          <WeekLink />
        </Suspense>
      }
      title={t("Today")}
    >
      <NewDay />
      <Suspense fallback={<TodaySkeleton />}>
        <Today />
      </Suspense>
    </SchoolRootPage>
  );
}
