"use client";

import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { useExtracted } from "next-intl";
import { ExportLessons } from "./export-lessons";
import { PartMenu } from "./part-menu";

/** What can be done to a course only the team opens. */
export function CourseActions({
  canEdit,
  course: { chapters, id, title },
  onDelete,
  onEdit,
  onOrder: order,
}: {
  canEdit: boolean;
  course: BrandCourseDetail;
  onDelete: () => void;
  onEdit: () => void;
  onOrder: () => void;
}) {
  const t = useExtracted();

  const onOrder = chapters.length > 1 ? order : undefined;

  return (
    <>
      {chapters.some((chapter) =>
        chapter.lessons.some((lesson) => lesson.state.status === "live"),
      ) && <ExportLessons courseId={id} />}
      {canEdit && (
        <PartMenu
          isPage
          label={t("Change “{title}”", { title })}
          onDelete={onDelete}
          onEdit={onEdit}
          onOrder={onOrder}
        />
      )}
    </>
  );
}
