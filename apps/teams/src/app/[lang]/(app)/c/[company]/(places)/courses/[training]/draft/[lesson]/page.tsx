import { LessonMenu } from "@/components/courses/lesson-menu";
import { MarkRead } from "@/components/courses/mark-read";
import { getCompanyPath } from "@/lib/company-paths";
import { getLessonEditorActions } from "@/lib/lesson-editor-actions";
import { getEditedLesson } from "@/lib/my-lessons";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getDraftPath } from "@/lib/training-paths";
import { BeingWritten } from "@zoonk/editor/lesson/being-written";
import { LessonEditor } from "@zoonk/editor/lesson/lesson-editor";
import { TryLesson } from "@zoonk/editor/preview/try-lesson";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/draft/[lesson]">;

async function readLesson({ params }: Pick<Props, "params">) {
  const { company, lesson: lessonId, training: trainingId } = await params;
  const { answer, organizationId } = await getEditedLesson({ company, lessonId });

  if (answer.status !== "ready") {
    notFound();
  }

  return { ...answer, company, organizationId, trainingId };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lesson } = await readLesson({ params });
  return { title: lesson.title };
}

async function Lesson({ params }: Pick<Props, "params">) {
  const { company, lesson, organizationId, subscribed, trainingId } = await readLesson({ params });

  const [training, cost] = await Promise.all([
    getTraining({ company, trainingId }).then(readyOrMissing),
    getWritingCost(company).then(readyOrMissing),
  ]);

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

async function LessonOnItsWay({ params }: Pick<Props, "params">) {
  const [t, { company, training: trainingId }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{
        href: getDraftPath({ company, trainingId }),
        label: t({
          description: "[lesson-course] A company's course of lessons.",
          id: "lessonCourse",
          message: "Course",
        }),
      }}
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </PlaceChildPage>
  );
}

export default function LessonPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <LessonOnItsWay params={params} />
        </Suspense>
      }
    >
      <Lesson params={params} />
    </Suspense>
  );
}
