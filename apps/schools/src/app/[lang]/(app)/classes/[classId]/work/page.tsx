import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPage } from "@/components/class/class-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { ClassWorkList } from "@/components/work/class-work-list";
import { GoAheadSwitches } from "@/components/work/go-ahead-switches";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassWorkPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getClassWork } from "@zoonk/core/schools/work/get-class-work";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/work">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "[noun] What a class was given to do.", message: "Work" }) };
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

export default async function ClassWorkPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage
          back={{
            href: "/classes",
            label: t({
              description: "The groups of students a school teaches.",
              message: "Classes",
            }),
          }}
          title={<PendingTitle />}
        >
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Work {...props} />
    </Suspense>
  );
}
