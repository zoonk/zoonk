"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { PictureField, usePictureProblems } from "./picture-field";

export function LogoField({
  color,
  logo,
  name,
  onChange,
}: {
  color: string | null;
  logo: string | null;
  name: string;
  /** Null takes it off. Answers `saved`, `tooSmall` or `unreadable`, and anything else is a save that failed. */
  onChange: (file: File | null) => Promise<string>;
}) {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const problems = usePictureProblems();
  const [saving, startTransition] = useTransition();

  function change(file: File | null) {
    startTransition(async () => {
      const { data: outcome } = await safeAsync(() => onChange(file));
      const problem = outcome && problems[outcome];

      if (problem) {
        showErrorToast(problem);
      } else if (outcome !== "saved") {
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
