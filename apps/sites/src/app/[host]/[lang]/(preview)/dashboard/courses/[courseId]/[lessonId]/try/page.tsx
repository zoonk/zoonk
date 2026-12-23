import { readyOrMissing } from "@/lib/dashboard-answer";
import { checkPreviewAnswerAction } from "@/lib/dashboard/preview-actions";
import { getLessonPreview } from "@zoonk/core/brands/courses/lesson-preview";
import { LessonPreview } from "@zoonk/editor/preview/lesson-preview";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses/[courseId]/[lessonId]/try">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Preview") };
}

async function Preview({ params }: Props) {
  const { courseId, lessonId } = await params;
  const { preview } = readyOrMissing(await getLessonPreview({ lessonId }));

  return (
    <LessonPreview
      check={checkPreviewAnswerAction}
      exitHref={`/dashboard/courses/${courseId}/${lessonId}`}
      preview={preview}
    />
  );
}

/** Someone on the team takes their lesson as a learner does, with nothing saved. */
export default function TryLessonPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Preview {...props} />
    </Suspense>
  );
}
