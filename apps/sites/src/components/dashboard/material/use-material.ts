"use client";

import { attachPicture } from "@/lib/dashboard/attach-picture";
import { removeDocumentAction } from "@/lib/dashboard/document-actions";
import { type DocumentUse } from "@zoonk/core/brands/documents/contract";
import { type OwnSource } from "@zoonk/core/brands/draft-asks/list-own-sources";
import { IMAGE_CONTENT_TYPES } from "@zoonk/core/library/sources/source-limits";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type Material } from "../sources/send-document";
import { useAddDocument } from "../sources/use-add-document";

export type MaterialPick = Material | { kind: "source"; source: OwnSource };

/** What an item became once it was sent, so sending again after a refusal never adds it twice. */
type Sent =
  | { id: string; isNew: boolean; kind: "document" }
  | { id: string; kind: "picture" }
  | { kind: "link"; url: string };

type Item = { id: string; pick: MaterialPick; sent: Sent | null };

export type SentMaterial = { documentIds: string[]; links: string[]; pictureIds: string[] };

const PICTURES: ReadonlySet<string> = new Set(IMAGE_CONTENT_TYPES);

/** A picture is for a screen to show. Anything else is read for its words. */
const isPicture = (pick: MaterialPick) => pick.kind === "file" && PICTURES.has(pick.file.type);

function toTitle(pick: MaterialPick): string {
  if (pick.kind === "source") {
    return pick.source.title;
  }

  return pick.kind === "file" ? pick.file.name : pick.url.replace(/^https?:\/\//iu, "");
}

function toChipKind(pick: MaterialPick): "file" | "image" | "link" {
  if (pick.kind === "source") {
    return pick.source.isFile ? "file" : "link";
  }

  if (pick.kind === "address") {
    return "link";
  }

  return isPicture(pick) ? "image" : "file";
}

/** Whether nothing of what was sent is left in the company's sources. */
async function takeBack(sent: Sent | null): Promise<boolean> {
  if (sent?.kind !== "document" || !sent.isNew) {
    return true;
  }

  const { data } = await safeAsync(() => removeDocumentAction(sent.id));
  return data?.status === "removed";
}

/**
 * Links, files, pictures and sources of the company's in any mix, sent when someone asks for what's
 * written from them. `readsSites` has a link read as a whole, with the pages under it.
 */
export function useMaterial({ readsSites, use }: { readsSites: boolean; use: DocumentUse }) {
  const t = useExtracted();
  const addDocument = useAddDocument();
  const [items, setItems] = useState<Item[]>([]);

  async function sendPicture(id: string, still: File): Promise<Sent | null> {
    const { data } = await safeAsync(() => attachPicture({ clip: null, id, still }));

    if (data?.status === "added") {
      return { id, kind: "picture" };
    }

    showErrorToast(
      data?.status === "tooSmall"
        ? t("“{name}” is too small to show.", { name: still.name })
        : t("“{name}” didn’t open. Try another picture.", { name: still.name }),
    );

    return null;
  }

  async function sendPick({ id, pick }: Item): Promise<Sent | null> {
    if (pick.kind === "source") {
      return { id: pick.source.id, isNew: false, kind: "document" };
    }

    if (pick.kind === "file" && isPicture(pick)) {
      return sendPicture(id, pick.file);
    }

    if (pick.kind === "address" && !readsSites) {
      return { kind: "link", url: pick.url };
    }

    const added = await addDocument(pick, use);

    return (
      added && { id: added.documentId, isNew: added.status === "added", kind: "document" as const }
    );
  }

  /** Null when something of it didn't go, which the person was told. `also` is typed and not added yet. */
  async function sendAll(also: readonly MaterialPick[]): Promise<SentMaterial | null> {
    const all = [...items, ...also.map((pick) => ({ id: crypto.randomUUID(), pick, sent: null }))];

    const done = await Promise.all(
      all.map(async (item) => ({ ...item, sent: item.sent ?? (await sendPick(item)) })),
    );

    setItems(done);
    const sent = done.flatMap((item) => item.sent ?? []);

    return sent.length < done.length
      ? null
      : {
          documentIds: sent.flatMap((one) => (one.kind === "document" ? one.id : [])),
          links: sent.flatMap((one) => (one.kind === "link" ? one.url : [])),
          pictureIds: sent.flatMap((one) => (one.kind === "picture" ? one.id : [])),
        };
  }

  async function send(also: readonly MaterialPick[] = []): Promise<SentMaterial | null> {
    const { data, error } = await safeAsync(() => sendAll(also));

    if (error) {
      showErrorToast(t("That didn’t go through. Try again."));
    }

    return data;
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
    add: (picks: readonly MaterialPick[]) =>
      setItems((current) => [
        ...current,
        ...picks.map((pick) => ({ id: crypto.randomUUID(), pick, sent: null })),
      ]),
    chips: items.map(({ id, pick }) => ({
      id,
      kind: toChipKind(pick),
      readStatus: "readable" as const,
      title: toTitle(pick),
    })),
    remove: (id: string) => void remove(id),
    send,
    sourceIds: items.flatMap(({ pick }) => (pick.kind === "source" ? pick.source.id : [])),
  };
}
