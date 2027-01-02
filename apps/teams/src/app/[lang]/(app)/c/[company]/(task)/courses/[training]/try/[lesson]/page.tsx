import { MarkRead } from "@/components/courses/mark-read";
import { checkPreviewAction } from "@/lib/actions/lesson-actions";
import { getTriedLesson } from "@/lib/my-lessons";
import { getWritingCost } from "@/lib/my-trainings";
import { missing } from "@/lib/ready-or-missing";
import { getCoursePath, getLessonEditPath } from "@/lib/training-paths";
import { LessonPreview } from "@zoonk/editor/preview/lesson-preview";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/try/[lesson]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Try it") };
}

async function Tried({ params }: Pick<Props, "params">) {
  const { company, lesson: lessonId, training: trainingId } = await params;

  const [{ answer, organizationId }, cost] = await Promise.all([
    getTriedLesson({ company, lessonId }),
    getWritingCost({ company, trainingId }),
  ]);

  if (answer.status !== "ready") {
    return missing();
  }

  const canEdit = cost.status === "ready" && cost.data.kind !== "noPlan";

  return (
    <>
      <LessonPreview
        check={checkPreviewAction.bind(null, organizationId)}
        editHref={canEdit ? getLessonEditPath({ company, lessonId, trainingId }) : undefined}
        exitHref={getCoursePath({ company, trainingId })}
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
