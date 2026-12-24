import { LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyRoom } from "@/components/room/lazy-room";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getAskPath } from "@/lib/school-paths";
import { getRoom, getTestRoom } from "@zoonk/core/schools/room/get-room";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/ask">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "A teacher asks the whole class at once.", message: "Ask everyone" }),
  };
}

function readId(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" && isUuid(value) ? value : undefined;
}

async function Room({ params, searchParams }: Props) {
  const [{ classId }, { skill, subject, test }] = await Promise.all([params, searchParams]);
  const testId = readId(test);

  if (!isUuid(classId)) {
    notFound();
  }

  const answer = testId
    ? await getTestRoom(testId)
    : await getRoom({ classId, classSubjectId: readId(subject), skillId: readId(skill) });

  if (answer.status === "signedOut") {
    return <LessonSignIn next={getAskPath({ classId })} />;
  }

  return <LazyRoom room={readyOrMissing(answer) ?? notFound()} />;
}

export default function AskPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Room {...props} />
    </Suspense>
  );
}
