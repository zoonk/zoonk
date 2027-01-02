import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { ClassLevels } from "@/components/writing/class-levels";
import { getGivenPointsPath } from "@/lib/check-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getGivenPath } from "@/lib/school-paths";
import { getAssignment } from "@zoonk/core/schools/work/get-class-work";
import { getClassWriting } from "@zoonk/core/schools/writing/get-writing";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/given/[assignmentId]/points">;

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "Opens how a class did on each thing its texts were read for.",
    message: "Each point",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Points({ params }: Props) {
  const { assignmentId } = await params;

  const [title, answer, writing] = await Promise.all([
    getTitle(),
    getAssignment({ assignmentId }),
    getClassWriting({ assignmentId }),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getGivenPointsPath(assignmentId)} />;
  }

  const given = readyOrMissing(answer);

  if (given.kind !== "writing") {
    notFound();
  }

  const seen = readyOrMissing(writing);

  // Nothing was graded yet, or its grades were taken back.
  if (!seen?.points.length) {
    return redirect({ href: getGivenPath(assignmentId), locale: await getAppLocale() });
  }

  return (
    <PlaceChildPage
      back={{ href: getGivenPath(assignmentId), label: given.title }}
      measure="column"
      title={title}
    >
      <ClassLevels given={given} writing={seen} />
    </PlaceChildPage>
  );
}

export default function PointsPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Points {...props} />
    </Suspense>
  );
}
