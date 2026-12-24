import { checkTriedAnswerAction } from "@/components/try/try-actions";
import { START_PATH } from "@/lib/site-paths";
import { openTriedLesson } from "@zoonk/core/teams/try/try-lesson";
import { LessonPreview } from "@zoonk/editor/preview/lesson-preview";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/start/lesson/[lesson]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Try it") };
}

/** One lesson whole, before any account. Nothing is saved, and code alone checks what somebody answers. */
async function Lesson({ params }: Pick<Props, "params">) {
  const { lesson: lessonId } = await params;
  const preview = await openTriedLesson(lessonId);

  if (!preview) {
    notFound();
  }

  return (
    <LessonPreview
      check={checkTriedAnswerAction}
      exitHref={START_PATH}
      isHelp
      isVisitor
      preview={preview}
    />
  );
}

export default function TriedLessonPage({ params }: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Lesson params={params} />
    </Suspense>
  );
}
