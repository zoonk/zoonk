"use client";

import { changeLogoAction } from "@/lib/dashboard/page-actions";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { PictureField, usePictureProblems } from "../picture-field";

export function LogoField({
  color,
  logo,
  name,
}: {
  color: string | null;
  logo: string | null;
  name: string;
}) {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const problems = usePictureProblems();
  const [saving, startTransition] = useTransition();

  function change(file: File | null) {
    startTransition(async () => {
      const { data } = await safeAsync(() => changeLogoAction(file));
      const problem = data && problems[data.status];

      if (problem) {
        showErrorToast(problem);
      } else if (data?.status !== "saved") {
        onFailed();
      }
    });
  }

  return (
    <PictureField
      busy={saving}
      label={logo ? t("Change logo") : t("Add logo")}
      onPick={change}
      onRemove={logo ? () => change(null) : undefined}
    >
      <CompanyMark className="size-14" color={color} logo={logo} name={name} />
    </PictureField>
  );
}
