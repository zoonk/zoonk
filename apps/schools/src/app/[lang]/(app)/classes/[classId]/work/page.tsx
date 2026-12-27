import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { ClassPage } from "@/components/class/class-page";
import { ClassWorkList } from "@/components/work/class-work-list";
import { GoAheadSwitches } from "@/components/work/go-ahead-switches";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassStagesPath, getClassWorkPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getClassWork } from "@zoonk/core/schools/work/get-class-work";
import { getClassStages } from "@zoonk/core/schools/writing/get-writing";
import { ListGroup, ListRowIconLink } from "@zoonk/learn/_components/list-group";
import { PenLineIcon } from "lucide-react";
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

  const [t, seen, given, stages] = await Promise.all([
    getExtracted(),
    getClass({ classId }),
    getClassWork({ classId }),
    getClassStages({ classId }),
  ]);

  if (seen.status === "signedOut") {
    return <SignInGate next={getClassWorkPath(classId)} />;
  }

  const { languages, mayGive, subjects, today, work } = readyOrMissing(given);

  return (
    <ClassPage seen={readyOrMissing(seen)} tab="work">
      {stages.status === "ready" && stages.data && (
        <ListGroup>
          <ListRowIconLink
            href={getClassStagesPath(classId)}
            icon={<PenLineIcon aria-hidden="true" />}
            title={t({
              description:
                "Opens how each child of a class writes, while they learn to: what stage each one is at.",
              message: "How they write",
            })}
          />
        </ListGroup>
      )}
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
