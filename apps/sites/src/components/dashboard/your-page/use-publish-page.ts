"use client";

import { publishPageAction, undoChangeAction } from "@/lib/dashboard/page-actions";
import { type BrandPageEdit } from "@zoonk/core/brands/pages/publish-brand-page";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** Puts an edit live at once, and offers the way back. */
export function usePublishPage() {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const [publishing, startTransition] = useTransition();

  function undo(batchId: string) {
    startTransition(async () => {
      const { data } = await safeAsync(() => undoChangeAction(batchId));

      if (!data?.undone) {
        showErrorToast(t("Someone changed it since, so it stays."));
      }
    });
  }

  function publish(edit: BrandPageEdit, onPublished: () => void) {
    startTransition(async () => {
      const { data } = await safeAsync(() => publishPageAction(edit));

      if (data?.status !== "published") {
        onFailed();
        return;
      }

      startTransition(onPublished);

      showSuccessToast(t("Your page is updated"), {
        label: t("Undo"),
        onClick: () => undo(data.batchId),
      });
    });
  }

  return { publish, publishing };
}
