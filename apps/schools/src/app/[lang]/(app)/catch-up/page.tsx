import { SignInGate } from "@/components/app/sign-in-gate";
import { CatchUp } from "@/components/student-app/catch-up";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getMyDay } from "@zoonk/core/schools/student/get-my-day";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("While you were away") };
}

async function Missed() {
  const answer = await getMyDay();

  if (answer.status === "signedOut") {
    return <SignInGate isStudents next="/catch-up" />;
  }

  const { catchUp, languages, today } = readyOrMissing(answer);
  return <CatchUp days={catchUp ?? []} languages={languages} today={today} />;
}

export default async function CatchUpPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      className="gap-9"
      title={t("While you were away")}
    >
      <Suspense fallback={<ListSkeleton />}>
        <Missed />
      </Suspense>
    </PlaceChildPage>
  );
}
