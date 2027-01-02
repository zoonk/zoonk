import { checkTriedAnswerAction } from "@/components/try/try-actions";
import { getTriedPath, readNeed } from "@/lib/try-paths";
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

/** Nothing is saved with us, and code alone checks what somebody answers. */
async function Lesson({ params, searchParams }: Props) {
  const [{ lesson: lessonId }, query] = await Promise.all([params, searchParams]);
  const preview = await openTriedLesson(lessonId);

  if (!preview) {
    notFound();
  }

  return (
    <LessonPreview
      check={checkTriedAnswerAction}
      exitHref={getTriedPath(readNeed(query))}
      isHelp
      isVisitor
      preview={preview}
    />
  );
}

export default function TriedLessonPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Lesson {...props} />
    </Suspense>
  );
}
