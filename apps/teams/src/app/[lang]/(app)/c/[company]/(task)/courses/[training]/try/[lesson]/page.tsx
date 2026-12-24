import { MarkRead } from "@/components/courses/mark-read";
import { checkPreviewAction } from "@/lib/actions/lesson-actions";
import { getTriedLesson } from "@/lib/my-lessons";
import { getLessonEditPath } from "@/lib/training-paths";
import { LessonPreview } from "@zoonk/editor/preview/lesson-preview";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/try/[lesson]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Try it") };
}

/** A lesson as people take it, for whoever writes it. Nothing is saved. */
async function Tried({ params }: Pick<Props, "params">) {
  const { company, lesson: lessonId, training: trainingId } = await params;
  const { answer, organizationId } = await getTriedLesson({ company, lessonId });

  if (answer.status !== "ready") {
    notFound();
  }

  return (
    <>
      <LessonPreview
        check={checkPreviewAction.bind(null, organizationId)}
        exitHref={getLessonEditPath({ company, lessonId, trainingId })}
        isHelp
        preview={answer.preview}
      />
      <MarkRead company={company} lessonId={lessonId} trainingId={trainingId} />
    </>
  );
}

export default function TryLessonPage({ params }: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Tried params={params} />
    </Suspense>
  );
}
