import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { TeacherDay } from "@/components/today/teacher-day";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { getToday } from "@zoonk/core/schools/day/get-day";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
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
import { SchoolIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Today") };
}

async function Today() {
  const [answer, mine] = await Promise.all([getToday(), getMySchools()]);

  if (answer.status !== "ready" || !mine) {
    return <SignInGate next="/today" />;
  }

  if (mine.schools.length === 0) {
    return <NoSchool />;
  }

  return <TeacherDay today={answer.data} />;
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
        <LearnLink className={buttonVariants()} href={NEW_SCHOOL_PATH}>
          {t({
            description: "Starts setting up the person's own school.",
            message: "Add a school",
          })}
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
    <SchoolRootPage title={t("Today")}>
      <Suspense fallback={<TodaySkeleton />}>
        <Today />
      </Suspense>
    </SchoolRootPage>
  );
}
