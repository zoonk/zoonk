"use client";

import {
  type DraftPicture,
  type LessonDraft,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type CoverPicture } from "@zoonk/core/brands/lessons/company-course";
import { OWN_PICTURE } from "@zoonk/core/brands/lessons/cover-drawings";
import { useEffect, useEffectEvent, useRef, useState } from "react";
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
 * The lesson's own first picture, which is its cover as soon as it's there when it's a photo. A
 * screenshot, full of words nobody can read that small, leaves the cover for someone to pick, and is
 * never offered. What someone picked stays until another picture comes first.
 */
export function usePhotoCover({
  canEdit,
  pictures,
  written: { draft, edit },
}: {
  canEdit: boolean;
  pictures: LessonPictures;
  written: Pick<WrittenDraft, "draft" | "edit">;
}): { offered: CoverPicture | null; picture: CoverPicture | null } {
  const first = findFirst(draft, pictures);
  const url = first?.picture.url ?? null;
  const settled = useRef(draft.cover ? url : null);
  const [photo, setPhoto] = useState<string | null>(null);

  const settle = useEffectEvent((isTaken: boolean) => {
    setPhoto(isTaken ? url : null);

    if (settled.current === url) {
      return;
    }

    settled.current = url;

    if (isTaken && draft.cover === null) {
      edit({ cover: OWN_PICTURE });
    }

    if (!isTaken && draft.cover === OWN_PICTURE) {
      edit({ cover: null });
    }
  });

  useEffect(() => {
    if (!url || !canEdit) {
      return;
    }

    const image = new Image();

    image.addEventListener("load", () => {
      const pixels = readPixels(image);

      if (pixels) {
        settle(isPhoto(pixels));
      }
    });

    // Without it, a browser shows a picture kept at another address and never lets a page read it.
    image.crossOrigin = "anonymous";
    image.src = url;

    return () => image.removeAttribute("src");
  }, [canEdit, url]);

  const picture = first && {
    frame: first.frame,
    height: first.picture.height,
    url: first.picture.url,
    width: first.picture.width,
  };

  return { offered: photo === url || draft.cover === OWN_PICTURE ? picture : null, picture };
}
