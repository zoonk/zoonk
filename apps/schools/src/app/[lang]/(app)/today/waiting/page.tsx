import { SignInGate } from "@/components/app/sign-in-gate";
import { leadsSchool } from "@/components/today/leaders/leads-school";
import { readLeader } from "@/components/today/leaders/read-leader";
import { LeaderWaiting } from "@/components/today/leaders/waiting-things";
import { readOwnDay } from "@/components/today/read-own-day";
import { EverythingWaiting } from "@/components/today/teacher-day";
import { WAITING_PATH } from "@/components/today/waiting-path";
import { TownWaitingList, readTown } from "@/components/town/town-day";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { getTestsLeft } from "@zoonk/core/schools/rounds/get-round";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PictureCardSkeleton, PictureCards } from "@zoonk/learn/_components/picture-card";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

const SKELETON_CARDS = 6;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Waiting for you") };
}

type OwnDay = NonNullable<Awaited<ReturnType<typeof readOwnDay>>>;

/** What waits for whoever runs a school: its children away and its families first. */
async function WaitingForLeader({
  current,
  read: { day, own, steps },
}: {
  current: CurrentSchool;
  read: OwnDay;
}) {
  const tests = current.areas.rounds ? await getTestsLeft(current.school.id) : null;

  const {
    away: _away,
    day: _day,
    ...facts
  } = await readLeader({
    current,
    day,
    schools: own.schools,
    steps,
    tests: tests?.status === "ready" ? tests.data.tests : [],
  });

  return <LeaderWaiting asOf={own.today.asOf} counts={own.counts} {...facts} />;
}

async function Waiting() {
  const [mine, current] = await Promise.all([getMySchools(), getCurrentSchool()]);

  if (!mine) {
    return <SignInGate next={WAITING_PATH} />;
  }

  const [read, town] = await Promise.all([readOwnDay({ current, mine }), readTown(current)]);

  if (!current || !read) {
    notFound();
  }

  return leadsSchool({ current, today: read.own.today }) ? (
    <WaitingForLeader current={current} read={read} />
  ) : (
    <>
      <EverythingWaiting {...read.own} hasMore={town !== null} />
      {town && <TownWaitingList {...town} />}
    </>
  );
}

function WaitingSkeleton() {
  return (
    <PictureCards aria-hidden="true">
      {Array.from({ length: SKELETON_CARDS }, (_, index) => (
        <PictureCardSkeleton key={index} />
      ))}
    </PictureCards>
  );
}

/** Everything that waits for somebody, past the few their Today shows. */
export default async function WaitingPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={t("Waiting for you")}>
      <Suspense fallback={<WaitingSkeleton />}>
        <Waiting />
      </Suspense>
    </PlaceChildPage>
  );
}
