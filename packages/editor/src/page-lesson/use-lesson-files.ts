"use client";

import {
  type DraftScreen,
  type LessonDraft,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { useEffect, useEffectEvent, useState } from "react";
import { type CutClip } from "./cut-clip";
import { newPicture, placeScreens } from "./new-screen";
import { isVideo, listMedia } from "./read-picture";
import { type LessonPictures } from "./use-pictures";
import { type WrittenDraft } from "./use-saved-draft";

/** A video waiting for someone to pick its moment, and the place it's for. */
type Waiting = { file: File; place: string };

export type FileTarget = { after: string | null } | { place: string };

/** Puts a picture in a draft at a screen or at an answer, wherever that is by now. */
export function putPicture(
  draft: LessonDraft,
  { pictureId, place }: { pictureId: string; place: string },
): LessonDraft {
  const change = (screen: DraftScreen): DraftScreen => {
    if (screen.type === "picture" && screen.id === place) {
      // Another picture has nothing where the old one's ring and frame were.
      return { ...screen, frame: null, pictureId, ring: null };
    }

    return screen.type === "which"
      ? {
          ...screen,
          options: screen.options.map((option) =>
            option.id === place ? { ...option, pictureId } : option,
          ),
        }
      : screen;
  };

  return { ...draft, screens: draft.screens.map((screen) => change(screen)) };
}

/**
 * Pasted or dropped anywhere on the page, a picture joins the lesson. Pasted words go where they're
 * typed, and a drop on a field that takes files is that field's.
 */
export function useFilesOnPage(onFiles: (files: File[]) => void) {
  const take = useEffectEvent((event: ClipboardEvent | DragEvent) => {
    const files =
      event instanceof DragEvent ? event.dataTransfer?.files : event.clipboardData?.files;

    const media = listMedia(files ?? []);
    const isFields = event.target instanceof HTMLInputElement && event.target.type === "file";

    if (media.length > 0 && !isFields) {
      event.preventDefault();
      onFiles(media);
    }
  });

  useEffect(() => {
    // Without it the browser opens the file in the page's place.
    const allow = (event: DragEvent) => event.preventDefault();
    document.addEventListener("dragover", allow);
    document.addEventListener("drop", take);
    document.addEventListener("paste", take);

    return () => {
      document.removeEventListener("dragover", allow);
      document.removeEventListener("drop", take);
      document.removeEventListener("paste", take);
    };
  }, []);
}

/**
 * Takes what someone picked, dropped or pasted into the lesson: each a screen of its own, in order,
 * or the picture of the place they picked it for. A video first asks for its moment.
 */
export function useLessonFiles({
  onAdded,
  pictures,
  written: { draft, update },
}: {
  /** The first screen it made. */
  onAdded: (id: string) => void;
  pictures: LessonPictures;
  written: Pick<WrittenDraft, "draft" | "update">;
}) {
  const [waiting, setWaiting] = useState<readonly Waiting[]>([]);

  function put(entries: readonly Waiting[]) {
    for (const { file, place } of entries.filter((entry) => !isVideo(entry.file))) {
      pictures.send(place, { clip: null, file });
    }

    const videos = entries.filter((entry) => isVideo(entry.file));
    setWaiting((current) => [...current, ...videos]);
  }

  function addScreens(files: readonly File[], after: string | null) {
    const added = files.map((file) => ({ file, screen: newPicture() }));

    update((now) => ({
      ...now,
      screens: placeScreens({
        added: added.map(({ screen }) => screen),
        after,
        screens: now.screens,
      }),
    }));

    put(added.map(({ file, screen }) => ({ file, place: screen.id })));

    if (added[0]) {
      onAdded(added[0].screen.id);
    }
  }

  function take(files: readonly File[], target: FileTarget) {
    if ("after" in target) {
      addScreens(files, target.after);
      return;
    }

    const [first, ...more] = files;

    if (first) {
      put([{ file: first, place: target.place }]);
    }

    if (more.length > 0 && draft.screens.some(({ id }) => id === target.place)) {
      addScreens(more, target.place);
    }
  }

  const next = () => setWaiting((current) => current.slice(1));

  return {
    take,
    /** The video whose moment is being picked, and what comes of it. */
    video: waiting[0] && {
      ...waiting[0],
      onClose: () => {
        const { place } = waiting[0] ?? {};

        // Nothing was picked for it, so its empty screen goes too.
        update((now) => ({
          ...now,
          screens: now.screens.filter(
            (screen) =>
              screen.id !== place ||
              screen.type !== "picture" ||
              screen.pictureId !== null ||
              screen.text !== "",
          ),
        }));

        next();
      },
      onCut: ({ clip, still }: CutClip) => {
        if (waiting[0]) {
          pictures.send(waiting[0].place, { clip, file: still.file });
        }

        next();
      },
    },
  };
}
