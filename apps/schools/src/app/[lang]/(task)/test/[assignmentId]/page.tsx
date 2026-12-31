import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyOwnTest } from "@/components/own-test/lazy-own-test";
import { WithOwnStudent } from "@/components/student-app/with-own-student";
import { getTestToTake } from "@zoonk/core/schools/tests/get-test";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/test/[assignmentId]">;

export { getTestMetadata as generateMetadata } from "@/lib/tests/test-metadata";

async function Test({ params }: Props) {
  const { assignmentId } = await params;

  if (!isUuid(assignmentId)) {
    return <LessonNotFound />;
  }

  const answer = await getTestToTake(assignmentId);

  if (answer.status === "signedOut") {
    return <LessonSignIn next={null} />;
  }

  return answer.status === "ready" && answer.data ? (
    <WithOwnStudent>
      <LazyOwnTest assignmentId={assignmentId} test={answer.data} />
    </WithOwnStudent>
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
