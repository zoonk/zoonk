import { StudentChildPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { HandIn } from "@/components/work/hand-in";
import { TeacherReply } from "@/components/work/teacher-reply";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getOwnWorkPath } from "@/lib/school-paths";
import { getOwnWork } from "@zoonk/core/schools/work/get-own-work";
import { PendingTitle } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/work/[assignmentId]">;
type Back = { href: string; label: string };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[class-work] Work a teacher gave.",
      id: "classWork",
      message: "Work",
    }),
  };
}

async function OwnWork({ back, params }: Props & { back: Back }) {
  const { assignmentId } = await params;
  const answer = await getOwnWork({ assignmentId });

  if (answer.status === "signedOut") {
    return <SignInGate isStudents next={getOwnWorkPath(assignmentId)} />;
  }

  const work = readyOrMissing(answer);

  return (
    <StudentChildPage back={back} title={work.title}>
      {work.is === "handIn" ? (
        <HandIn assignmentId={assignmentId} key={assignmentId} task={work} />
      ) : (
        <TeacherReply assignmentId={assignmentId} reply={work} />
      )}
    </StudentChildPage>
  );
}

export default async function OwnWorkPage(props: Props) {
  const t = await getExtracted();
  const back = { href: "/today", label: t("Today") };

  return (
    <Suspense
      fallback={
        <StudentChildPage back={back} title={<PendingTitle />}>
          <div aria-hidden="true" className="flex flex-col gap-3">
            <Skeleton className="h-4 w-80 max-w-full rounded-sm" />
            <Skeleton className="h-4 w-56 rounded-sm" />
          </div>
        </StudentChildPage>
      }
    >
      <OwnWork {...props} back={back} />
    </Suspense>
  );
}
