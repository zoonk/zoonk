"use client";

import { saveCrestAction } from "@/lib/school-look-actions";
import { useSayItSaved } from "@/lib/use-setting-change";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { MarkField } from "@zoonk/ui/components/mark-field";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";

/** The school's crest, or its initials on its color until it has one. */
export function CrestField({
  color,
  crestUrl,
  name,
  schoolId,
}: {
  color: string | null;
  crestUrl: string | null;
  name: string;
  schoolId: string;
}) {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const sayItSaved = useSayItSaved();

  async function change(file: File | null) {
    const { data } = await safeAsync(() => saveCrestAction(schoolId, file));

    if (data?.status === "tooSmall" || data?.status === "unreadable") {
      return data.status;
    }

    if (data?.status === "ready") {
      sayItSaved();
    } else {
      onFailed();
    }

    return null;
  }

  return (
    <MarkField
      accept="image/png,image/jpeg,image/webp"
      color={color}
      logo={crestUrl}
      name={name}
      onChange={change}
      words={{
        pick: crestUrl
          ? t({ description: "Replaces a school's crest.", message: "Change crest" })
          : t({ description: "Puts a school's own crest in.", message: "Add crest" }),
        remove: t({
          description: "[company-content] Takes a school's crest off.",
          id: "removeSchoolCrest",
          message: "Remove",
        }),
        tooBig: t("That picture is over 4 MB. Choose a smaller one."),
        tooSmall: t("That picture is too small to look sharp. Choose a larger one."),
        unreadable: t("We couldn’t open that picture. Try a PNG or JPEG."),
      }}
    />
  );
}
