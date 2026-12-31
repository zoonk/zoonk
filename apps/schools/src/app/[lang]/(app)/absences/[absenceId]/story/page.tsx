import { ClosedCase } from "@/components/absences/closed-case";
import { WhatHappened } from "@/components/absences/what-happened";
import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { getAbsencePath, getAbsenceStoryPath } from "@/lib/absence-paths";
import { readCase } from "@/lib/read-case";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/absences/[absenceId]/story">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Opens everything done about a child who's away, in order.",
    message: "What happened so far",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Story({ params, searchParams }: Props) {
  const [{ absenceId }, { school }, title] = await Promise.all([params, searchParams, getTitle()]);
  const found = await readCase({ absenceId, school });

  if (found.status === "signedOut") {
    return <SignInGate next={getAbsenceStoryPath({ absenceId, schoolId: String(school) })} />;
  }

  const { absence, schoolId, seen } = found;

  return absence ? (
    <PlaceChildPage
      back={{ href: getAbsencePath({ absenceId, schoolId }), label: absence.name }}
      measure="column"
      title={title}
    >
      <WhatHappened absence={absence} timeZone={seen.timeZone} today={seen.today} />
    </PlaceChildPage>
  ) : (
    <ClosedCase />
  );
}

export default function StoryPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<WaitingPage from="today" />}>
      <Story params={params} searchParams={searchParams} />
    </Suspense>
  );
}
