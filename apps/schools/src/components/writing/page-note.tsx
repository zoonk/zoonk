"use client";

import { useExtracted } from "next-intl";
import { type usePhotoText } from "./use-photo-text";

/** While a photo of a page becomes words, and after: they're the student's to put right. */
export function PageNote({
  isEnough,
  isReading,
  wasRead,
}: Pick<ReturnType<typeof usePhotoText>, "isEnough" | "isReading" | "wasRead">) {
  const t = useExtracted();

  if (!isReading && !wasRead && !isEnough) {
    return null;
  }

  if (isEnough && !isReading) {
    return (
      <p className="text-sm font-medium" role="status">
        {t({
          description:
            "A student took a photo of their page, and no more photos are turned into text for them today. The photo itself is kept.",
          message: "Type this page, or hand in your paper",
        })}
      </p>
    );
  }

  return (
    <p className="text-sm font-medium" role="status">
      {isReading
        ? t({
            description: "A photo of a handwritten page is being turned into text.",
            message: "Reading your page…",
          })
        : t("Read it through and fix what the photo got wrong")}
    </p>
  );
}
