import { checkKeptAnswerAction } from "@/lib/actions/keep-right-actions";
import { getKeptLesson } from "@/lib/keep-right";
import { missing } from "@/lib/ready-or-missing";
import { getStillRightPath } from "@/lib/training-paths";
import { LessonPreview } from "@zoonk/editor/preview/lesson-preview";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/still-right/[lesson]">;

// copied-on-purpose: Next reads a page's title and first look from its own file.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Try it") };
}

async function Lesson({ params }: Pick<Props, "params">) {
  const { company, lesson: lessonId, training: trainingId } = await params;
  const preview = await getKeptLesson({ company, lessonId, trainingId });

  return (
    <LessonPreview
      check={checkKeptAnswerAction.bind(null, { company, trainingId })}
      exitHref={getStillRightPath({ company, trainingId })}
      isHelp
      preview={preview ?? (await missing())}
    />
  );
}

export default function LessonToKeepPage({ params }: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Lesson params={params} />
    </Suspense>
  );
}
