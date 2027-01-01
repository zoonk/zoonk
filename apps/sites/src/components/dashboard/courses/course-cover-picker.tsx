"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { OWN_PICTURE } from "@zoonk/core/brands/lessons/cover-icons";
import { CoverPicker } from "@zoonk/editor/page-lesson/cover-picker";
import { useExtracted } from "next-intl";
import { usePublish } from "../use-publish";

/** Picks the icon beside a course on the company's page, which every language of it shows. */
export function CourseCoverPicker({
  onClose,
  onPage: { cover, placeId },
}: {
  onClose: () => void;
  onPage: Pick<NonNullable<BrandCourseDetail["onPage"]>, "cover" | "placeId">;
}) {
  const t = useExtracted();
  const { publish } = usePublish();

  return (
    <CoverPicker
      current={cover}
      onClose={onClose}
      onPick={(picked) =>
        publish({
          message: t("Updated"),
          save: () =>
            publishEditAction({
              id: placeId,
              model: "AcademyCourse",
              set: { cover: picked },
              was: { cover: cover ?? OWN_PICTURE },
            }),
        })
      }
      photo={null}
    />
  );
}
