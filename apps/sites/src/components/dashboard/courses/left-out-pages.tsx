"use client";

import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useAddPart } from "./use-add-part";

/** The pages a suggested course has no lesson from, each a press away from having one. */
export function LeftOutPages({
  canEdit,
  course: { chapters, id, leftOut },
}: {
  canEdit: boolean;
  course: BrandCourseDetail;
}) {
  const t = useExtracted();
  const { add, adding } = useAddPart();
  const last = chapters.at(-1);

  return (
    canEdit &&
    last &&
    leftOut.length > 0 && (
      <PageSection>
        <PageSectionTitle className="text-muted-foreground">
          {t({
            description:
              "Under the lessons our AI suggested from a company's docs: the pages of those docs it has no lesson from.",
            message: "Left out",
          })}
        </PageSectionTitle>
        <ListGroup>
          {leftOut.map(({ id: pageId, title, why }) => (
            <ListRowButton
              aria-label={t("Add “{title}”", { title })}
              chevron={false}
              disabled={adding}
              key={pageId}
              onClick={() =>
                add({
                  courseId: id,
                  message: t("Lesson added"),
                  opens: false,
                  part: { chapterId: last.id, kind: "lesson", pageId, title },
                })
              }
            >
              <ListRowIcon>
                <PlusIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{title}</ListRowTitle>
                {why && <ListRowDescription>{why}</ListRowDescription>}
              </ListRowContent>
            </ListRowButton>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
