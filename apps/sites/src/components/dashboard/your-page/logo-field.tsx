"use client";

import { changeLogoAction } from "@/lib/dashboard/page-actions";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { MarkField } from "@zoonk/ui/components/mark-field";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";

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

  async function change(file: File | null) {
    const { data } = await safeAsync(() => changeLogoAction(file));

    if (data?.status === "tooSmall" || data?.status === "unreadable") {
      return data.status;
    }

    if (data?.status !== "saved") {
      onFailed();
    }

    return null;
  }

  return (
    <MarkField
      accept="image/png,image/jpeg,image/svg+xml,image/webp"
      color={color}
      logo={logo}
      name={name}
      onChange={change}
      words={{
        pick: logo ? t("Change logo") : t("Add logo"),
        remove: t({
          description: "[company-content] Takes a company's logo off its page.",
          id: "removeCompanyContent",
          message: "Remove",
        }),
        tooBig: t("That picture is over 4 MB. Choose a smaller one."),
        tooSmall: t("That picture is too small to look sharp. Choose a larger one."),
        unreadable: t("We couldn’t open that picture. Try a PNG or JPEG."),
      }}
    />
  );
}
