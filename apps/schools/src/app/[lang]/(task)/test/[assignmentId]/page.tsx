import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyOwnTest } from "@/components/own-test/lazy-own-test";
import { getOwnTestPath } from "@/lib/school-paths";
import { getOwnTest } from "@zoonk/core/schools/tests/get-test";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/test/[assignmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "[noun] A test a teacher gives a class.", message: "Test" }) };
}

async function Test({ params }: Props) {
  const { assignmentId } = await params;

  if (!isUuid(assignmentId)) {
    return <LessonNotFound />;
  }

  const answer = await getOwnTest(assignmentId);

  if (answer.status === "signedOut") {
    return <LessonSignIn next={getOwnTestPath(assignmentId)} />;
  }

  return answer.status === "ready" && answer.data ? (
    <LazyOwnTest assignmentId={assignmentId} test={answer.data} />
  ) : (
    <LessonNotFound />
  );
}

export default function OwnTestPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Test {...props} />
    </Suspense>
  );
}
