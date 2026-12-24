"use client";

import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useShowOnPage } from "../show-on-page";
import { ExportLessons } from "./export-lessons";
import { PartMenu } from "./part-menu";

type OnPage = NonNullable<BrandCourseDetail["onPage"]>;

/** A course on the page is taken off it instead of deleted. */
function ShownAction({ onPage: { isHidden, placeId } }: { onPage: OnPage }) {
  const t = useExtracted();
  const { setShown, showing } = useShowOnPage();

  return (
    <Button
      busy={showing}
      onClick={() => setShown({ id: placeId, shown: isHidden })}
      size="bar"
      variant="outline"
    >
      {isHidden
        ? t({ description: "Puts a hidden course back on a company's page.", message: "Show" })
        : t({ description: "Takes a course off a company's page.", message: "Hide" })}
    </Button>
  );
}

/** What can be done with the whole course, at the end of its page's bar. */
export function CourseActions({
  canEdit,
  course: { chapters, id, onPage, title },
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
      {chapters.some((chapter) => chapter.lessons.some((lesson) => lesson.isWritten)) && (
        <ExportLessons courseId={id} />
      )}
      {onPage && <ShownAction onPage={onPage} />}
      {canEdit && (!onPage || onOrder) && (
        <PartMenu
          isPage
          label={t("Change “{title}”", { title })}
          onDelete={onPage ? undefined : onDelete}
          onEdit={onPage ? undefined : onEdit}
          onOrder={onOrder}
        />
      )}
    </>
  );
}
