"use client";

import { type DocumentUse } from "@zoonk/core/brands/documents/contract";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { type Material, sendDocument } from "./send-document";

/** Adds a document and says why when it can't. Null then. */
export function useAddDocument() {
  const t = useExtracted();

  return async function addDocument(material: Material, use: DocumentUse) {
    const { data } = await safeAsync(() => sendDocument({ material, use }));

    if (data?.status === "added" || data?.status === "alreadyAdded") {
      return data;
    }

    showErrorToast(
      data?.status === "invalid" && material.kind === "address"
        ? t("We can’t open that address. Check it and try again.")
        : t("That didn’t go through. Try again."),
    );

    return null;
  };
}
