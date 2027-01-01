"use client";

import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { PageSample } from "@zoonk/ui/patterns/company-page/page-sample";
import { useExtracted } from "next-intl";

const COVER_WIDTH = 24;

/** The page in small, or under a preview of the whole of it, the button only its lessons have. */
export function FormSample({
  lesson,
  ...sample
}: Omit<React.ComponentProps<typeof PageSample>, "action" | "label" | "lesson"> & {
  /** Its first one. A page can have none yet. */
  lesson?: Pick<CompanyCourse, "cover" | "title">;
}) {
  const t = useExtracted();

  return (
    <PageSample
      action={t("Continue")}
      lesson={
        lesson
          ? {
              cover: (
                <LessonCoverPicture className="size-6" cover={lesson.cover} width={COVER_WIDTH} />
              ),
              title: lesson.title,
            }
          : null
      }
      {...sample}
    />
  );
}
