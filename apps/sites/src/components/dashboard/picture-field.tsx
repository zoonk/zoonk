"use client";

import { PictureField as SharedPictureField } from "@zoonk/learner-web/components/picture-field";
import { useExtracted } from "next-intl";

/** Why a file can't be the picture beside a name. Any other failure isn't the file's. */
export function usePictureProblems(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    tooSmall: t("That picture is too small to look sharp. Choose a larger one."),
    unreadable: t("We couldn’t open that picture. Try a PNG or JPEG."),
  };
}

/** The picture beside a company's or a product's name, with what changes it. */
export function PictureField({
  label,
  ...field
}: Omit<React.ComponentProps<typeof SharedPictureField>, "accept" | "words"> & { label: string }) {
  const t = useExtracted();

  return (
    <SharedPictureField
      {...field}
      accept="image/png,image/jpeg,image/svg+xml,image/webp"
      words={{
        pick: label,
        remove: t({
          description: "[company-content] Takes the picture beside a name off a company's page.",
          id: "removeCompanyContent",
          message: "Remove",
        }),
        tooBig: t("That picture is over 4 MB. Choose a smaller one."),
      }}
    />
  );
}
