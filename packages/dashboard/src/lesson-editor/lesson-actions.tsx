"use client";

import { type BrandLessonDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ExternalLinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { publishChangeAction } from "../changes/change-actions";
import { usePublish } from "../changes/use-publish";
import { EditPart } from "../courses/edit-part";
import { PartMenu } from "../courses/part-menu";

/** What can be done with a lesson as a whole: take it as a learner, name it, or delete it. */
export function LessonActions({
  canEdit,
  courseHref,
  isOnly,
  lesson: { description, id, title, writing },
}: {
  canEdit: boolean;
  courseHref: string;
  /** The last lesson of its chapter goes with the chapter, from the course's page. */
  isOnly: boolean;
  lesson: Pick<BrandLessonDetail, "description" | "id" | "title" | "writing">;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { publish } = usePublish();
  const [editing, setEditing] = useState(false);

  return (
    <>
      {writing === "completed" && (
        <a
          className={buttonVariants({ size: "bar", variant: "outline" })}
          href={`/learn/${id}`}
          rel="noopener"
          target="_blank"
        >
          {t("Try it")}
          <ExternalLinkIcon aria-hidden="true" data-icon="inline-end" />
        </a>
      )}
      {canEdit && (
        <PartMenu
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
