"use client";

import { removeDocumentAction } from "@/lib/dashboard/document-actions";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type Material } from "../sources/send-document";
import { useAddDocument } from "../sources/use-add-document";

/** `documentId` is null for an address that was in the company's docs before. */
type Sent = { documentId: string | null };

type CourseMaterial = {
  id: string;
  material: Material;
  /** The document it became, so writing again after a refusal never adds it twice. */
  sent: Sent | null;
};

/** Whether nothing of what was sent is left in the company's docs. */
async function takeBack(sent: Sent | null): Promise<boolean> {
  const documentId = sent?.documentId;

  if (!documentId) {
    return true;
  }

  const { data } = await safeAsync(() => removeDocumentAction(documentId));
  return data?.status === "removed";
}

/** The files and links a team's course is written from. They join its private docs as it's written. */
export function useCourseMaterial() {
  const t = useExtracted();
  const [items, setItems] = useState<CourseMaterial[]>([]);
  const addDocument = useAddDocument();

  async function sendItem(item: CourseMaterial): Promise<CourseMaterial> {
    if (item.sent) {
      return item;
    }

    const added = await addDocument(item.material, "team");
    const documentId = added?.status === "added" ? added.documentId : null;
    return { ...item, sent: added && { documentId } };
  }

  async function send(): Promise<boolean> {
    const sent = await Promise.all(items.map((item) => sendItem(item)));
    setItems(sent);
    return sent.every((item) => item.sent !== null);
  }

  async function remove(id: string): Promise<void> {
    const item = items.find((candidate) => candidate.id === id);

    if (item && (await takeBack(item.sent))) {
      setItems((current) => current.filter((candidate) => candidate.id !== id));
    } else {
      showErrorToast(t("That didn’t go through. Try again."));
    }
  }

  return {
    add: (materials: Material[]) =>
      setItems((current) => [
        ...current,
        ...materials.map((material) => ({ id: crypto.randomUUID(), material, sent: null })),
      ]),
    chips: items.map(({ id, material }) => ({
      id,
      kind: material.kind === "file" ? ("file" as const) : ("link" as const),
      readStatus: "readable" as const,
      title: material.kind === "file" ? material.file.name : material.url,
    })),
    remove: (id: string) => void remove(id),
    send,
  };
}
