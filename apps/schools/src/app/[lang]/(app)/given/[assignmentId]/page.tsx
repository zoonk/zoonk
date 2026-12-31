import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { GivenWork } from "@/components/work/given-work";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getGivenPath, getTestPath } from "@/lib/school-paths";
import { getAssignment, getClassReading } from "@zoonk/core/schools/work/get-class-work";
import { getClassWriting } from "@zoonk/core/schools/writing/get-writing";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/given/[assignmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[class-work] What a class was given to do.",
      id: "classWork",
      message: "Work",
    }),
  };
}

async function Given({ params }: Props) {
  const { assignmentId } = await params;
  const answer = await getAssignment({ assignmentId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getGivenPath(assignmentId)} />;
  }

  const given = readyOrMissing(answer);

  // A test has a page of its own.
  if (given.kind === "test") {
    return redirect({ href: getTestPath(assignmentId), locale: await getAppLocale() });
  }

  const reading = given.kind === "readAloud" ? await getClassReading({ assignmentId }) : null;
  const writing = given.kind === "writing" ? await getClassWriting({ assignmentId }) : null;
  const points = writing && readyOrMissing(writing).points;

  return (
    <GivenWork
      given={given}
      hasPoints={points !== null && points.length > 0}
      reading={reading && readyOrMissing(reading)}
    />
  );
}

export default function GivenPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="today" />}>
      <Given {...props} />
    </Suspense>
  );
}
