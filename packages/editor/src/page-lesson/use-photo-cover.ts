"use client";

import {
  type DraftPicture,
  type LessonDraft,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type CoverPicture } from "@zoonk/core/brands/lessons/company-course";
import { OWN_PICTURE } from "@zoonk/core/brands/lessons/cover-drawings";
import { useEffect, useEffectEvent, useRef } from "react";
import { isPhoto } from "./is-photo";
import { readPixels } from "./read-pixels";
import { type LessonPictures } from "./use-pictures";
import { type WrittenDraft } from "./use-saved-draft";

function findFirst({ screens }: LessonDraft, pictures: LessonPictures) {
  const first = screens.find((screen) => screen.type === "picture");

  const picture: DraftPicture | null =
    first?.type === "picture" ? pictures.at(first.id, first.pictureId).picture : null;

  return first?.type === "picture" && picture ? { frame: first.frame, picture } : null;
}

/**
 * The lesson's own first picture. A photo is its cover as soon as it's there; a screenshot, full of
 * words nobody could read on a card, leaves the cover for someone to pick. One picked by hand stays
 * until another picture comes first.
 */
export function usePhotoCover({
  canEdit,
  pictures,
  written: { draft, edit },
}: {
  canEdit: boolean;
  pictures: LessonPictures;
  written: Pick<WrittenDraft, "draft" | "edit">;
}): CoverPicture | null {
  const first = findFirst(draft, pictures);
  const url = first?.picture.url ?? null;
  const judged = useRef(draft.cover ? url : null);

  const judge = useEffectEvent((isTaken: boolean) => {
    if (isTaken && draft.cover === null) {
      edit({ cover: OWN_PICTURE });
    }

    if (!isTaken && draft.cover === OWN_PICTURE) {
      edit({ cover: null });
    }
  });

  useEffect(() => {
    if (!url || !canEdit || judged.current === url) {
      return;
    }

    const image = new Image();

    image.addEventListener("load", () => {
      const pixels = readPixels(image);

      if (pixels) {
        judged.current = url;
        judge(isPhoto(pixels));
      }
    });

    image.src = url;

    return () => image.removeAttribute("src");
  }, [canEdit, url]);

  return (
    first && {
      frame: first.frame,
      height: first.picture.height,
      url: first.picture.url,
      width: first.picture.width,
    }
  );
}
