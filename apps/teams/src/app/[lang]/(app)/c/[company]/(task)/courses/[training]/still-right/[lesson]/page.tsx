import { checkKeptAnswerAction } from "@/lib/actions/keep-right-actions";
import { getStillRightPath } from "@/lib/training-paths";
import { openLessonToKeep } from "@zoonk/core/teams/results/keep-right";
import { LessonPreview } from "@zoonk/editor/preview/lesson-preview";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/still-right/[lesson]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Try it") };
}

/** A lesson as people take it, for whoever says if it's still right. Nothing is saved. */
async function Lesson({ params }: Pick<Props, "params">) {
  const { company, lesson: lessonId, training: trainingId } = await params;
  const preview = await openLessonToKeep({ company, lessonId, trainingId });

  return (
    <LessonPreview
      check={checkKeptAnswerAction.bind(null, { company, trainingId })}
      exitHref={getStillRightPath({ company, trainingId })}
      preview={preview ?? notFound()}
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
