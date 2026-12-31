import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { OwnTestReview } from "@/components/marks/own-test-review";
import { OwnHand } from "@/components/safety/own-hand";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getOwnTestPath } from "@/lib/school-paths";
import { getOwnTest } from "@zoonk/core/schools/marks/get-marks";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/my-marks/[assignmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A student's own marks.", message: "My grades" }) };
}

async function Review({
  back,
  params,
}: Pick<Props, "params"> & { back: { href: string; label: string } }) {
  const { assignmentId } = await params;
  const me = await getMyName();

  if (!me?.isStudent) {
    return <SignInGate isStudents next={getOwnTestPath(assignmentId)} />;
  }

  const answer = await getOwnTest({ assignmentId, personId: me.personId });

  // Before its results are out, it reads as one that isn't there.
  return (
    <OwnTestReview
      assignmentId={assignmentId}
      back={back}
      hand={<OwnHand />}
      test={readyOrMissing(answer) ?? notFound()}
    />
  );
}

export default async function OwnTestPage({ params }: Props) {
  const t = await getExtracted();

  const back = {
    href: "/my-marks",
    label: t({ description: "A student's own marks.", message: "My grades" }),
  };

  return (
    <ListPage back={back}>
      <Review back={back} params={params} />
    </ListPage>
  );
}
