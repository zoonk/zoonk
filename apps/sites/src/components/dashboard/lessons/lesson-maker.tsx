"use client";

import { type LessonDraft } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { PageLessonEditor } from "@zoonk/editor/page-lesson/page-lesson-editor";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { takeFiles } from "./picked-files";
import { PUBLISHED_PARAM } from "./published-param";
import { useMakerActions } from "./use-maker-actions";

export function LessonMaker({ lesson }: { lesson: EditedPageLesson & { draft: LessonDraft } }) {
  const router = useRouter();
  const { course, draft, id } = lesson;
  const actions = useMakerActions({ draft, isNew: course === null });

  return (
    <PageLessonEditor
      actions={actions}
      lesson={lesson}
      onPublished={({ isNew, lessonId }) => {
        if (isNew) {
          router.replace(`/dashboard/lessons/${lessonId}?${PUBLISHED_PARAM}=1`);
        }
      }}
      onTry={() => router.push(`/dashboard/lessons/${id}/try`)}
      takeFiles={() => takeFiles(id)}
    />
  );
}
