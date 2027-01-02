"use client";

import { MyFace } from "@/components/look/my-face";
import { useExtracted } from "next-intl";
import { AccountSheet } from "./account-sheet";

export function FaceSheet({
  onClose,
  ...mine
}: Pick<React.ComponentProps<typeof MyFace>, "account" | "company"> & { onClose: () => void }) {
  const t = useExtracted();

  return (
    <AccountSheet
      onClose={onClose}
      title={t({
        description:
          "Names a set of small pictures for a screen reader. Somebody picks which one their team sees beside their name.",
        message: "Your picture",
      })}
    >
      <MyFace {...mine} />
    </AccountSheet>
  );
}
