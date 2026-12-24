"use client";

import { useState } from "react";
import { sendAddress, sendFile, useReadableFiles } from "./send-files";

export type Picked = { id: string; title: string };

type Item = Picked & {
  /** What it became once it was sent, so asking again never adds it twice. */
  documentId: string | null;
  source: { file: File } | { url: string } | null;
};

/** The files, links and documents one course is written from. Nothing else of the company's is read for it. */
export function useCourseMaterial(company: string, picked: Picked | null) {
  const [items, setItems] = useState<Item[]>(() =>
    picked ? [{ ...picked, documentId: picked.id, source: null }] : [],
  );

  const takeReadable = useReadableFiles();

  const add = (added: readonly Omit<Item, "id">[]) =>
    setItems((current) => [
      ...current,
      ...added
        .filter(
          ({ documentId }) =>
            !documentId || current.every((item) => item.documentId !== documentId),
        )
        .map((item) => ({ ...item, id: crypto.randomUUID() })),
    ]);

  async function sendItem(item: Item): Promise<Item> {
    if (item.documentId || !item.source) {
      return item;
    }

    const answer =
      "file" in item.source
        ? await sendFile({ company, file: item.source.file })
        : await sendAddress({ company, url: item.source.url });

    return { ...item, documentId: answer.status === "ready" ? answer.data.documentId : null };
  }

  return {
    addFiles: (files: File[]) =>
      add(
        takeReadable(files).map((file) => ({
          documentId: null,
          source: { file },
          title: file.name,
        })),
      ),
    addLink: (url: string) => add([{ documentId: null, source: { url }, title: url }]),
    chips: items.map(({ id, source, title }) => ({
      id,
      kind: source && "url" in source ? ("link" as const) : ("file" as const),
      readStatus: "readable" as const,
      title,
    })),
    items,
    pick: ({ id, title }: Picked) => add([{ documentId: id, source: null, title }]),
    remove: (id: string) => setItems((current) => current.filter((item) => item.id !== id)),
    /** The documents they are now. Null when one couldn't be sent. */
    send: async (): Promise<string[] | null> => {
      const sent = await Promise.all(items.map((item) => sendItem(item)));
      setItems(sent);
      const documentIds = sent.flatMap(({ documentId }) => documentId ?? []);
      return documentIds.length === sent.length ? documentIds : null;
    },
  };
}

export type CourseMaterial = ReturnType<typeof useCourseMaterial>;
