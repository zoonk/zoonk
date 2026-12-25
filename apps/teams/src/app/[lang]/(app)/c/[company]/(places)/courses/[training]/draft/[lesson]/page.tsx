import { LessonMenu } from "@/components/courses/lesson-menu";
import { MarkRead } from "@/components/courses/mark-read";
import { getCompanyPath } from "@/lib/company-paths";
import { getLessonEditorActions } from "@/lib/lesson-editor-actions";
import { getEditedLesson } from "@/lib/my-lessons";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { missing, readyOrMissing } from "@/lib/ready-or-missing";
import { getDraftPath } from "@/lib/training-paths";
import { BeingWritten } from "@zoonk/editor/lesson/being-written";
import { LessonEditor } from "@zoonk/editor/lesson/lesson-editor";
import { TryLesson } from "@zoonk/editor/preview/try-lesson";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/draft/[lesson]">;

/** One read for the page and the tab's name: whichever came first would hold back the other. */
async function readLesson({ params }: Pick<Props, "params">) {
  const { company, lesson: lessonId, training: trainingId } = await params;

  const [{ answer, organizationId }, training, cost] = await Promise.all([
    getEditedLesson({ company, lessonId }),
    getTraining({ company, trainingId }),
    getWritingCost(company),
  ]);

  if (answer.status !== "ready") {
    return missing();
  }

  return {
    ...answer,
    company,
    cost: readyOrMissing(cost),
    organizationId,
    training: readyOrMissing(training),
    trainingId,
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lesson } = await readLesson({ params });
  return { title: lesson.title };
}

async function Lesson({ params }: Pick<Props, "params">) {
  const { company, cost, lesson, organizationId, subscribed, training, trainingId } =
    await readLesson({ params });

  const draftPath = getDraftPath({ company, trainingId });
  const isWritten = lesson.screens.length > 0;
  const canEdit = subscribed || cost.kind !== "noPlan";

  return (
    <PlaceChildPage
      actions={
        isWritten && (
          <>
            <TryLesson
              canEdit={canEdit}
              href={getCompanyPath(company, `/courses/${trainingId}/try/${lesson.id}`)}
              lesson={lesson}
            />
            <LessonMenu
              company={company}
              cost={cost}
              lessonId={lesson.id}
              trainingId={trainingId}
            />
          </>
        )
      }
      back={{ href: draftPath, label: training.title }}
      title={lesson.title}
    >
      {!isWritten && lesson.writing === "running" ? (
        <BeingWritten />
      ) : (
        <LessonEditor
          actions={getLessonEditorActions(organizationId)}
          canEdit={canEdit}
          coursePath={draftPath}
          hasReview={false}
          lesson={lesson}
        />
      )}
      {isWritten && <MarkRead company={company} lessonId={lesson.id} trainingId={trainingId} />}
    </PlaceChildPage>
  );
}

// copied-on-purpose: Next reads a page's title and first look from its own file.
export default async function LessonPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton
          back={t({
            description: "[lesson-course] A company's course of lessons.",
            id: "lessonCourse",
            message: "Course",
          })}
        />
      }
    >
      <Lesson params={params} />
    </Suspense>
  );
}
