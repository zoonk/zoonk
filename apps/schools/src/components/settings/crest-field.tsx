"use client";

import { saveCrestAction } from "@/lib/school-look-actions";
import { useSayItSaved } from "@/lib/use-setting-change";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { PictureField } from "@zoonk/learner-web/components/picture-field";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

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

  const [saving, startTransition] = useTransition();

  const problems: Partial<Record<string, string>> = {
    tooSmall: t("That picture is too small to look sharp. Choose a larger one."),
    unreadable: t("We couldn’t open that picture. Try a PNG or JPEG."),
  };

  function change(file: File | null) {
    startTransition(async () => {
      const { data } = await safeAsync(() => saveCrestAction(schoolId, file));
      const problem = data && problems[data.status];

      if (problem) {
        showErrorToast(problem);
      } else if (data?.status === "ready") {
        sayItSaved();
      } else {
        onFailed();
      }
    });
  }

  return (
    <PictureField
      accept="image/png,image/jpeg,image/webp"
      busy={saving}
      onPick={change}
      onRemove={crestUrl ? () => change(null) : undefined}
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
      }}
    >
      <CompanyMark className="size-14" color={color} logo={crestUrl} name={name} />
    </PictureField>
  );
}
