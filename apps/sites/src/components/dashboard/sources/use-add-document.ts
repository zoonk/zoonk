"use client";

import { type DocumentUse } from "@zoonk/core/brands/documents/contract";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { type Material, sendDocument } from "./send-document";
import { useRefusalWords } from "./use-refusal-words";

/** Adds a document and says why when it can't. Null then. */
export function useAddDocument() {
  const refusalWords = useRefusalWords();

  return async function addDocument(material: Material, use: DocumentUse) {
    const { data } = await safeAsync(() => sendDocument({ material, use }));

    if (data?.status === "added" || data?.status === "alreadyAdded") {
      return data;
    }

    showErrorToast(refusalWords({ kind: material.kind, status: data?.status ?? "failed" }));
    return null;
  };
}
