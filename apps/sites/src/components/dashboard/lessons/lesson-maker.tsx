"use client";

import { type LessonDraft } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { PageLessonEditor } from "@zoonk/editor/page-lesson/page-lesson-editor";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useChangedLesson } from "./changed-lesson";
import { takeFiles } from "./picked-files";
import { PUBLISHED_PARAM } from "./published-param";
import { useMakerActions } from "./use-maker-actions";

export function LessonMaker({
  courseHref,
  lesson,
  opensAtMissing,
}: {
  /** The course someone came from, or the one it's in. */
  courseHref: string | null;
  lesson: EditedPageLesson & { draft: LessonDraft };
  opensAtMissing: boolean;
}) {
  const router = useRouter();
  const { course, id } = lesson;
  const goesWithCourse = course !== null && !course.isLive && courseHref !== null;
  const actions = useMakerActions();
  const { setIsChanged } = useChangedLesson();

  return (
    <PageLessonEditor
      actions={actions}
      lesson={lesson}
      onChanged={setIsChanged}
      onDone={goesWithCourse ? () => router.push(courseHref) : undefined}
      onPublished={({ isNew, lessonId }) => {
        if (isNew) {
          router.replace(`/dashboard/lessons/${lessonId}?${PUBLISHED_PARAM}=1`);
        }
      }}
      onTry={() => router.push(`/dashboard/lessons/${id}/try`)}
      opensAtMissing={opensAtMissing}
      takeFiles={() => takeFiles(id)}
    />
  );
}
