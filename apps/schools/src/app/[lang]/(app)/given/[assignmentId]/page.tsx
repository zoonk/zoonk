import { SignInGate } from "@/components/app/sign-in-gate";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { GivenWork } from "@/components/work/given-work";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getGivenPath } from "@/lib/school-paths";
import { getAssignment, getClassReading } from "@zoonk/core/schools/work/get-class-work";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/given/[assignmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "[noun] What a class was given to do.", message: "Work" }) };
}

async function Given({ params }: Props) {
  const { assignmentId } = await params;
  const answer = await getAssignment({ assignmentId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getGivenPath(assignmentId)} />;
  }

  const given = readyOrMissing(answer);
  const reading = given.kind === "readAloud" ? await getClassReading({ assignmentId }) : null;
  return <GivenWork given={given} reading={reading && readyOrMissing(reading)} />;
}

export default async function GivenPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={<PendingTitle />}>
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Given {...props} />
    </Suspense>
  );
}
