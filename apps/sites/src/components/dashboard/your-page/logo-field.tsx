"use client";

import { changeLogoAction } from "@/lib/dashboard/page-actions";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { FileButton } from "@zoonk/ui/components/file-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** What one request to our servers can carry. */
const MAX_BYTES = 4_000_000;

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
  const [saving, startTransition] = useTransition();

  function change(file: File | null) {
    if (file && file.size > MAX_BYTES) {
      showErrorToast(t("That picture is over 4 MB. Choose a smaller one."));
      return;
    }

    startTransition(async () => {
      const { data } = await safeAsync(() => changeLogoAction(file));

      if (data?.status === "tooSmall") {
        showErrorToast(t("That picture is too small to look sharp. Choose a larger one."));
      } else if (data?.status === "unreadable") {
        showErrorToast(t("We couldn’t open that picture. Try a PNG or JPEG."));
      } else if (data?.status !== "saved") {
        onFailed();
      }
    });
  }

  return (
    <div aria-busy={saving} className="flex flex-wrap items-center gap-4">
      <CompanyMark className="size-14" color={color} logo={logo} name={name} />
      <div className="flex gap-2">
        <FileButton
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          disabled={saving}
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            event.target.value = "";

            if (file) {
              change(file);
            }
          }}
        >
          {logo ? t("Change logo") : t("Add logo")}
        </FileButton>
        {logo && (
          <Button busy={saving} onClick={() => change(null)} variant="ghost">
            {t({
              description: "[company-content] Takes a company's logo off its page.",
              id: "removeCompanyContent",
              message: "Remove",
            })}
          </Button>
        )}
      </div>
    </div>
  );
}
