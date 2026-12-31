"use client";

import {
  type DraftPicture,
  type DraftScreen,
  type LessonDraft,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { toPartArea } from "@zoonk/core/library/steps/contract/picture-part";
import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { useState } from "react";
import { type CutClip, cutClip } from "./cut-clip";
import { newPicture, placeScreens } from "./new-screen";
import { isVideo } from "./read-picture";
import { type LessonPictures } from "./use-pictures";
import { type WrittenDraft } from "./use-saved-draft";

/** A video waiting for someone to pick its moment, and the place it's for. */
type Waiting = { file: File; place: string };

export type FileTarget = { after: string | null } | { place: string };

/** What's kept of a clip, and what's ringed on it, both as shares of the clip as it was. */
export type ClipCrop = {
  clip: NonNullable<DraftPicture["clip"]>;
  part: PictureArea;
  ring: PictureArea | null;
};

/** Puts a picture in a draft at a screen or at an answer, wherever that is by now. */
export function putPicture(
  draft: LessonDraft,
  { pictureId, place }: { pictureId: string | null; place: string },
): LessonDraft {
  const change = (screen: DraftScreen): DraftScreen => {
    if (screen.type === "picture" && screen.id === place) {
      return { ...screen, pictureId };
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
 * A place waiting for another picture. It has none until that one arrives, so a lesson never goes
 * live with one nobody sees in its place, and nothing is where the old one's ring and frame were.
 */
function emptyPlace(draft: LessonDraft, place: string): LessonDraft {
  const screens = draft.screens.map((screen) =>
    screen.type === "picture" && screen.id === place
      ? { ...screen, frame: null, ring: null }
      : screen,
  );

  return putPicture({ ...draft, screens }, { pictureId: null, place });
}

function putRing(
  draft: LessonDraft,
  { place, ring }: { place: string; ring: PictureArea },
): LessonDraft {
  return {
    ...draft,
    screens: draft.screens.map((screen) =>
      screen.type === "picture" && screen.id === place ? { ...screen, ring } : screen,
    ),
  };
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

  /** It's emptied as another is picked: while that's on its way, someone already rings it. */
  function send(place: string, picked: Parameters<LessonPictures["send"]>[1]) {
    update((now) => emptyPlace(now, place));
    pictures.send(place, picked);
  }

  function put(entries: readonly Waiting[]) {
    for (const { file, place } of entries.filter((entry) => !isVideo(entry.file))) {
      send(place, { clip: null, file });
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

  /** Whether it worked: the clip is cut again on this device, so what's cropped out goes nowhere. */
  async function cropClip(place: string, { clip, part, ring }: ClipCrop): Promise<boolean> {
    const end = clip.durationMs / MS_PER_SECOND;

    const { data: cut } = await safeAsync(async () => {
      const answer = await fetch(clip.url);
      return cutClip({ end, file: await answer.blob(), part, start: 0, stillAt: end });
    });

    if (!cut) {
      return false;
    }

    send(place, { clip: cut.clip, file: cut.still.file });

    if (ring) {
      update((now) => putRing(now, { place, ring: toPartArea(ring, part) }));
    }

    return true;
  }

  return {
    cropClip,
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
          send(waiting[0].place, { clip, file: still.file });
        }

        next();
      },
    },
  };
}
