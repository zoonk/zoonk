import { LeftSchool } from "@/components/app/left-school";
import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { LockedOut } from "@/components/keys/locked-out";
import { FirstDay } from "@/components/today/first-day";
import { getCurrentSchool } from "@/lib/current-school";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getFirstDay } from "@zoonk/core/schools/schools/get-school-start";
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
  const [t, person, current] = await Promise.all([
    getExtracted(),
    getSignedInPerson(),
    getCurrentSchool(),
  ]);

  if (!person) {
    return <SignInGate next="/today" />;
  }

  if (current) {
    const schoolId = current.school.id;
    const facts = await getFirstDay({ schoolId });

    return (
      <div className="flex flex-col gap-8">
        <LeftSchool />
        <LockedOut />
        {facts.status === "ready" && <FirstDay facts={facts.data} schoolId={schoolId} />}
      </div>
    );
  }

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
    <div aria-hidden="true" className="flex flex-col gap-4">
      <Skeleton className="size-6 rounded-md" />
      <Skeleton className="h-4 w-48 rounded-sm" />
      <Skeleton className="h-9 w-32 rounded-lg" />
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
