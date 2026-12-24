"use client";

import { publishChangeAction } from "@/lib/dashboard/change-actions";
import { type BrandLessonDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { TryLesson } from "@zoonk/editor/preview/try-lesson";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePublish } from "../use-publish";
import { EditPart } from "./edit-part";
import { PartMenu } from "./part-menu";

/** What can be done with a lesson as a whole: take it as a learner, name it, or delete it. */
export function LessonActions({
  canEdit,
  courseHref,
  isOnly,
  lesson,
}: {
  canEdit: boolean;
  courseHref: string;
  /** The last lesson of its chapter goes with the chapter, from the course's page. */
  isOnly: boolean;
  lesson: BrandLessonDetail;
}) {
  const { description, id, title, writing } = lesson;
  const t = useExtracted();
  const router = useRouter();
  const { publish } = usePublish();
  const [editing, setEditing] = useState(false);

  return (
    <>
      {writing === "completed" && (
        <TryLesson canEdit={canEdit} href={`${courseHref}/${id}/try`} lesson={lesson} />
      )}
      {canEdit && (
        <PartMenu
          isPage
          label={t("Change “{title}”", { title })}
          onDelete={
            isOnly
              ? undefined
              : () =>
                  publish({
                    message: t("Lesson deleted"),
                    onPublished: () => router.push(courseHref),
                    save: () => publishChangeAction({ archive: true, id, model: "Lesson" }),
                  })
          }
          onEdit={() => setEditing(true)}
        />
      )}
      {editing && (
        <EditPart
          onClose={() => setEditing(false)}
          part={{ description, id, model: "Lesson", title }}
        />
      )}
    </>
  );
}
