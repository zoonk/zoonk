import { StudentChildPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { KindPicture } from "@/components/look/picture";
import { ThingHead } from "@/components/look/thing-head";
import { CatchUp } from "@/components/student-app/catch-up";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getMyDay } from "@zoonk/core/schools/student/get-my-day";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "What a class did on the days a student wasn't at school.",
      message: "What you missed",
    }),
  };
}

async function Missed() {
  const answer = await getMyDay();

  if (answer.status === "signedOut") {
    return <SignInGate isStudents next="/catch-up" />;
  }

  const { day, languages, today } = readyOrMissing(answer);
  return <CatchUp days={day.catchUp ?? []} languages={languages} today={today} />;
}

export default async function CatchUpPage() {
  const t = await getExtracted();

  return (
    <StudentChildPage
      back={{ href: "/today", label: t("Today") }}
      className="gap-9"
      header={
        <ThingHead
          art={<KindPicture className="size-full" kind="missed" />}
          title={t({
            description: "What a class did on the days a student wasn't at school.",
            message: "What you missed",
          })}
        />
      }
    >
      <Suspense fallback={<ListSkeleton />}>
        <Missed />
      </Suspense>
    </StudentChildPage>
  );
}
