"use client";

import { type DocumentUse } from "@zoonk/core/brands/documents/contract";
import { useState } from "react";
import { type Material } from "../docs/send-document";
import { useAddDocument } from "../docs/use-add-document";

type CourseMaterial = {
  id: string;
  material: Material;
  /** Who it was added for, so writing again after a refusal never adds it twice. */
  use: DocumentUse | null;
};

/** The files and links a course is written from. They join the company's docs as it's written. */
export function useCourseMaterial() {
  const [items, setItems] = useState<CourseMaterial[]>([]);
  const addDocument = useAddDocument();

  async function send(use: DocumentUse): Promise<boolean> {
    const sent = await Promise.all(
      items.map(async (item) =>
        item.use === use || (await addDocument(item.material, use)) ? { ...item, use } : item,
      ),
    );

    setItems(sent);
    return sent.every((item) => item.use === use);
  }

  return {
    add: (materials: Material[]) =>
      setItems((current) => [
        ...current,
        ...materials.map((material) => ({ id: crypto.randomUUID(), material, use: null })),
      ]),
    chips: items.map(({ id, material }) => ({
      id,
      kind: material.kind === "file" ? ("file" as const) : ("link" as const),
      readStatus: "readable" as const,
      title: material.kind === "file" ? material.file.name : material.url,
    })),
    remove: (id: string) => setItems((current) => current.filter((item) => item.id !== id)),
    send,
  };
}
