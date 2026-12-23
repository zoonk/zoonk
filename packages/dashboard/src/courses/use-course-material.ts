"use client";

import { type DocumentUse } from "@zoonk/core/brands/documents/contract";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { removeDocumentAction } from "../documents/document-actions";
import { type Material } from "../documents/send-document";
import { useAddDocument } from "../documents/use-add-document";

type Sent = {
  /** Null for an address that was in the company's docs before. */
  documentId: string | null;
  use: DocumentUse;
};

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

/** The files and links a course is written from. They join the company's docs as it's written. */
export function useCourseMaterial() {
  const t = useExtracted();
  const [items, setItems] = useState<CourseMaterial[]>([]);
  const addDocument = useAddDocument();

  /** A document meant for the team that went out for customers is taken back before anything else. */
  async function sendItem(item: CourseMaterial, use: DocumentUse): Promise<CourseMaterial> {
    if (item.sent?.use === use) {
      return item;
    }

    if (!(await takeBack(item.sent))) {
      showErrorToast(t("That didn’t go through. Try again."));
      return item;
    }

    const added = await addDocument(item.material, use);
    const documentId = added?.status === "added" ? added.documentId : null;
    return { ...item, sent: added && { documentId, use } };
  }

  async function send(use: DocumentUse): Promise<boolean> {
    const sent = await Promise.all(items.map((item) => sendItem(item, use)));
    setItems(sent);
    return sent.every((item) => item.sent?.use === use);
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
