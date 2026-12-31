import { SignInGate } from "@/components/app/sign-in-gate";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getLeader } from "@/components/today/leaders/get-leader";
import { LeaderWaiting } from "@/components/today/leaders/waiting-things";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Waiting for you") };
}

async function Waiting() {
  const leader = await getLeader();

  if (!leader) {
    return <SignInGate next="/today/waiting" />;
  }

  const { away: _away, day, ...facts } = leader;
  return <LeaderWaiting asOf={day?.asOf ?? new Date().toISOString()} {...facts} />;
}

export default async function WaitingPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={t("Waiting for you")}>
      <Suspense fallback={<ListSkeleton />}>
        <Waiting />
      </Suspense>
    </PlaceChildPage>
  );
}
