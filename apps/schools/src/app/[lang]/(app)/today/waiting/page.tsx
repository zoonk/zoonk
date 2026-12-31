import { SignInGate } from "@/components/app/sign-in-gate";
import { readOwnDay } from "@/components/today/read-own-day";
import { EverythingWaiting } from "@/components/today/teacher-day";
import { WAITING_PATH } from "@/components/today/waiting-path";
import { getCurrentSchool } from "@/lib/current-school";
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

async function Waiting() {
  const [mine, current] = await Promise.all([getMySchools(), getCurrentSchool()]);

  if (!mine) {
    return <SignInGate next={WAITING_PATH} />;
  }

  const read = await readOwnDay({ current, mine });

  if (!read) {
    notFound();
  }

  return <EverythingWaiting {...read.own} />;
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
