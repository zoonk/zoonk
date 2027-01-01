import { countToWrite } from "@/components/courses/count-to-write";
import { isOnItsWay } from "@/components/courses/is-on-its-way";
import { LessonMenu } from "@/components/courses/lesson-menu";
import { MarkRead } from "@/components/courses/mark-read";
import { NotWritten } from "@/components/courses/not-written";
import { getCompanyPath } from "@/lib/company-paths";
import { getLessonEditorActions } from "@/lib/lesson-editor-actions";
import { getEditedLesson } from "@/lib/my-lessons";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { missing, readyOrMissing } from "@/lib/ready-or-missing";
import { getCoursePath } from "@/lib/training-paths";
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
    getWritingCost({ company, trainingId }),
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

  const draftPath = getCoursePath({ company, trainingId });
  const hasScreens = lesson.screens.length > 0;

  const edition = training.editions.find(({ lessons }) =>
    lessons.some(({ id }) => id === lesson.id),
  );

  const writing = edition?.lessons.find(({ id }) => id === lesson.id)?.writing;
  const hasFailed = writing === "failed";
  const isWritten = hasScreens && !hasFailed;
  const canEdit = subscribed || cost.kind !== "noPlan";

  return (
    <PlaceChildPage
      actions={
        hasScreens && (
          <>
            <TryLesson
              canEdit={canEdit}
              href={getCompanyPath(company, `/courses/${trainingId}/try/${lesson.id}`)}
              lesson={lesson}
            />
            {!hasFailed && (
              <LessonMenu
                company={company}
                cost={cost}
                lessonId={lesson.id}
                trainingId={trainingId}
              />
            )}
          </>
        )
      }
      back={{ href: draftPath, label: training.title }}
      title={lesson.title}
    >
      {edition && hasFailed && (
        <NotWritten
          company={company}
          cost={cost}
          hasScreens={hasScreens}
          languageId={edition === training.editions[0] ? undefined : edition.id}
          lessons={countToWrite(edition)}
          trainingId={trainingId}
        />
      )}
      {lesson.writing === "running" || (writing && isOnItsWay({ writing })) ? (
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
