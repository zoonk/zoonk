"use client";

import { type NamedDrawing } from "@zoonk/core/brands/lessons/cover-drawing-files";
import { type CoverChoice, OWN_PICTURE } from "@zoonk/core/brands/lessons/cover-drawings";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useState } from "react";
import { usePageLessonActions } from "./page-lesson-actions";

/** The drawings a cover is picked from, which only a device that shows them asks for. */
export function useCoverDrawings({
  cover,
  saved,
}: {
  cover: CoverChoice | null;
  /** The one the lesson came with, if any. */
  saved: NamedDrawing | null;
}) {
  const { listDrawings } = usePageLessonActions();
  const [drawings, setDrawings] = useState<readonly NamedDrawing[] | null>(null);
  const [isFailed, setIsFailed] = useState(false);

  function load() {
    void safeAsync(() => listDrawings()).then(({ data }) => {
      setDrawings(data ?? null);
      setIsFailed(!data);
    });
  }

  function retry() {
    setIsFailed(false);
    load();
  }

  const known = drawings ?? (saved ? [saved] : []);
  const drawing = known.find(({ name }) => name === cover)?.drawing ?? null;
  // A colleague picked another one meanwhile.
  const isUnknown = drawings === null && cover !== null && cover !== OWN_PICTURE && !drawing;
  const loadUnknown = useEffectEvent(load);

  useEffect(() => {
    if (isUnknown) {
      loadUnknown();
    }
  }, [isUnknown]);

  return { drawing, drawings, isFailed, load, retry };
}

export type CoverDrawings = ReturnType<typeof useCoverDrawings>;
