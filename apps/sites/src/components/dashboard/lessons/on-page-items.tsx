"use client";

import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { QrCodeIcon, SquareArrowOutUpRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What a menu offers for a course or a lesson people can open. */
export function OnPageItems({ onLink, path }: { onLink: () => void; path: string }) {
  const t = useExtracted();

  return (
    <>
      <DropdownMenuItem render={<a href={path} rel="noreferrer" target="_blank" />}>
        <SquareArrowOutUpRightIcon aria-hidden="true" />
        {t("See it on your page")}
      </DropdownMenuItem>
      <DropdownMenuItem aria-haspopup="dialog" onClick={onLink}>
        <QrCodeIcon aria-hidden="true" />
        {t({
          description: "Opens a lesson's link to copy and its QR code, to hand to people.",
          message: "Link and QR code",
        })}
      </DropdownMenuItem>
    </>
  );
}
