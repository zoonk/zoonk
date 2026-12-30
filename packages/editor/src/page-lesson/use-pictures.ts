"use client";

import { type DraftPicture } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useRef, useState } from "react";
import { type CutClip } from "./cut-clip";
import { type AttachAnswer, usePageLessonActions } from "./page-lesson-actions";
import { readPicture } from "./read-picture";

export type PictureProblem = Exclude<AttachAnswer["status"], "added">;

/** A picture on its way: this device shows it before our storage has it. */
export type SentPicture = { preview: DraftPicture | null; problem: PictureProblem | null };

/** What someone picked for one place, read and cut on this device. */
export type Picked = { clip: CutClip["clip"] | null; file: File };

/**
 * The pictures of a lesson by their ids, and the ones being sent by the place they're for. A place is
 * a screen's id, or an answer's.
 */
export function usePictures({
  onAdded,
  saved,
}: {
  /** Puts the picture where it was picked for, unless that's gone by now. */
  onAdded: (place: string, pictureId: string) => void;
  saved: readonly DraftPicture[];
}) {
  const { attach } = usePageLessonActions();
  const [pictures, setPictures] = useState(() => new Map(saved.map((row) => [row.id, row])));
  const [sent, setSent] = useState<ReadonlyMap<string, SentPicture>>(new Map());
  const picked = useRef(new Map<string, Picked>());
  const urls = useRef<string[]>([]);

  useEffect(() => {
    const { current } = urls;
    return () => current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function toUrl(file: Blob): string {
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    return url;
  }

  const setPlace = (place: string, value: SentPicture | null) =>
    setSent((current) => {
      const next = new Map(current);

      if (value) {
        next.set(place, value);
      } else {
        next.delete(place);
      }

      return next;
    });

  async function send(place: string, { clip, file }: Picked): Promise<void> {
    picked.current.set(place, { clip, file });
    setPlace(place, { preview: null, problem: null });
    const read = await readPicture(file);

    if (!read) {
      setPlace(place, { preview: null, problem: "unreadable" });
      return;
    }

    const preview = {
      clip: clip && { durationMs: clip.durationMs, url: toUrl(clip.file) },
      height: read.height,
      id: crypto.randomUUID(),
      url: toUrl(read.file),
      width: read.width,
    };

    setPlace(place, { preview, problem: null });

    const { data } = await safeAsync(() => attach({ clip, id: preview.id, still: read.file }));

    // Another one was picked for the same place meanwhile.
    if (picked.current.get(place)?.file !== file) {
      return;
    }

    if (data?.status !== "added") {
      setPlace(place, { preview, problem: data?.status ?? "failed" });
      return;
    }

    // This device's own copy goes on showing, so nothing flashes as the other one loads.
    const { id } = data.picture;
    setPictures((current) => new Map(current).set(id, { ...preview, id }));
    picked.current.delete(place);
    setPlace(place, null);
    onAdded(place, id);
  }

  return {
    add: (more: readonly DraftPicture[]) =>
      setPictures((current) => {
        const news = more.filter(({ id }) => !current.has(id));

        return news.length > 0
          ? new Map([...current, ...news.map((row) => [row.id, row] as const)])
          : current;
      }),
    /** What a place shows: what's on its way there, or the picture the draft names. */
    at: (place: string, pictureId: string | null) => {
      const now = sent.get(place);

      return {
        isSending: now !== undefined && now.problem === null,
        picture: now?.preview ?? (pictureId ? (pictures.get(pictureId) ?? null) : null),
        problem: now?.problem ?? null,
      };
    },
    isSending: [...sent.values()].some(({ problem }) => problem === null),
    pictures,
    send: (place: string, one: Picked) => void send(place, one),
    sendAgain: (place: string) => {
      const again = picked.current.get(place);

      if (again) {
        void send(place, again);
      }
    },
  };
}

export type LessonPictures = ReturnType<typeof usePictures>;
export type ShownPicture = ReturnType<LessonPictures["at"]>;
