import { OfficeDay } from "@/components/absences/office-day";
import { LeftSchool } from "@/components/app/left-school";
import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { FamilyDay } from "@/components/family/family-day";
import { LockedOut } from "@/components/keys/locked-out";
import { AsksForMe } from "@/components/safety/asks-for-me";
import { StudentToday } from "@/components/student-app/student-today";
import { FirstDay, hasFirstDay } from "@/components/today/first-day";
import { TeacherDay } from "@/components/today/teacher-day";
import { canKeepClasses, canSeeContract } from "@/lib/can-open";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { getToday } from "@zoonk/core/schools/day/get-day";
import { getFirstDay } from "@zoonk/core/schools/schools/get-school-start";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { listNextPlans } from "@zoonk/core/schools/teaching/get-plan-list";
import { getPlansToRead } from "@zoonk/core/schools/teaching/get-plans-to-read";
import { getPlanNews } from "@zoonk/core/schools/teaching/plan-news";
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
async function readFirstDay({ areas, school }: CurrentSchool) {
  const answer = areas.settings === "change" ? await getFirstDay({ schoolId: school.id }) : null;
  return answer?.status === "ready" && hasFirstDay(answer.data) ? answer.data : null;
}

/** Plans waiting for whoever looks after the school's classes, where somebody reads them first. */
async function countPlansToRead({ areas, school }: CurrentSchool): Promise<number> {
  const answer = canKeepClasses(areas) ? await getPlansToRead({ schoolId: school.id }) : null;
  return answer?.status === "ready" ? answer.data.length : 0;
}

/** Only a teacher has a week to look at. */
async function WeekLink() {
  const current = await getCurrentSchool();
  const t = await getExtracted();

  return (
    current?.areas.teaching === "change" && (
      <LearnLink className={buttonVariants({ size: "lg", variant: "outline" })} href="/week">
        <CalendarDaysIcon aria-hidden="true" data-icon="inline-start" />
        {t({ description: "[noun] A teacher's classes of one week.", message: "Week" })}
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
      <StaffToday />
      {hasFamily && <FamilyDay isOnly={false} />}
    </div>
  );
}

async function StaffToday() {
  const [answer, current] = await Promise.all([getToday(), getCurrentSchool()]);

  if (answer.status !== "ready") {
    return <SignInGate next="/today" />;
  }

  if (!current) {
    return <NoSchool />;
  }

  const [firstDay, nextPlans, news, toRead] = await Promise.all([
    readFirstDay(current),
    answer.data.hasClasses ? listNextPlans() : [],
    answer.data.hasClasses ? getPlanNews() : [],
    countPlansToRead(current),
  ]);

  // Someone who teaches has their day first: a class is on now, and the rest can wait.
  return (
    <div className="flex flex-col gap-10">
      <LeftSchool />
      <LockedOut />
      <OfficeDay schoolId={current.school.id} />
      {(answer.data.hasClasses || !firstDay) && (
        <TeacherDay news={news} nextPlans={nextPlans} toRead={toRead} today={answer.data} />
      )}
      {firstDay && (
        <FirstDay
          facts={firstDay}
          paysFor={canSeeContract(current.areas)}
          schoolId={current.school.id}
        />
      )}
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
      <Suspense fallback={null}>
        <AsksForMe />
      </Suspense>
      <Suspense fallback={<TodaySkeleton />}>
        <Today />
      </Suspense>
    </SchoolRootPage>
  );
}
