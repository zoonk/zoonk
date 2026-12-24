import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { ClassPage } from "@/components/class/class-page";
import { ClassWorkList } from "@/components/work/class-work-list";
import { GoAheadSwitches } from "@/components/work/go-ahead-switches";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassWorkPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getClassWork } from "@zoonk/core/schools/work/get-class-work";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/work">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "What a class was given to do.", message: "Work" }) };
}

async function Work({ params }: Props) {
  const { classId } = await params;
  const [seen, given] = await Promise.all([getClass({ classId }), getClassWork({ classId })]);

  if (seen.status === "signedOut") {
    return <SignInGate next={getClassWorkPath(classId)} />;
  }

  const { languages, mayGive, subjects, today, work } = readyOrMissing(given);

  return (
    <ClassPage seen={readyOrMissing(seen)} tab="work">
      <ClassWorkList languages={languages} subjects={subjects} today={today} work={work} />
      {mayGive && <GoAheadSwitches languages={languages} subjects={subjects} />}
    </ClassPage>
  );
}

export default function ClassWorkPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Work {...props} />
    </Suspense>
  );
}
