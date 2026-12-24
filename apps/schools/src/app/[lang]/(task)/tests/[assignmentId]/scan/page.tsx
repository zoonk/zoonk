import { LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyScan } from "@/components/scan/lazy-scan";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getScanPath } from "@/lib/school-paths";
import { getTestPaper } from "@zoonk/core/schools/tests/get-test";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/tests/[assignmentId]/scan">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[button] Reads a pile of paper tests with the phone's camera.",
      message: "Read the tests",
    }),
  };
}

async function Scan({ params }: Props) {
  const { assignmentId } = await params;

  if (!isUuid(assignmentId)) {
    notFound();
  }

  const answer = await getTestPaper(assignmentId);

  return answer.status === "signedOut" ? (
    <LessonSignIn next={getScanPath(assignmentId)} />
  ) : (
    <LazyScan assignmentId={assignmentId} paper={readyOrMissing(answer) ?? notFound()} />
  );
}

export default function ScanPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Scan {...props} />
    </Suspense>
  );
}
