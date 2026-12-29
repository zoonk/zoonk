"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { type PictureOutcome } from "./page-picture-request";

export function useShowPictureOutcome() {
  const t = useExtracted();
  const saveFailed = useChangeSaveFailed();

  return (outcome: PictureOutcome) => {
    switch (outcome) {
      case "saved":
        return;
      case "refused":
        showErrorToast(
          t({
            description: "When a picture somebody chose for their public page breaks the rules.",
            message: "That picture can’t go on a public page. Try another one.",
          }),
        );

        return;
      case "unreadable":
        showErrorToast(
          t({
            description: "When a file somebody chose as a picture isn't one we can open.",
            message: "We couldn’t open that file. Use a JPEG, PNG or WebP picture.",
          }),
        );

        return;
      case "limited":
        showErrorToast(
          t({
            description: "When somebody changed their public page too many times today.",
            message: "That’s a lot of changes for one day. Try again tomorrow.",
          }),
        );

        return;
      case "failed":
        saveFailed();
        return;
      default:
        outcome satisfies never;
    }
  };
}
