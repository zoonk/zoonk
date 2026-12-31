"use client";

import { type DrawnDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { useState } from "react";
import {
  type DrawnDraft,
  NO_DRAFT,
  drawnDraftSchema,
  findProblems,
  isDraftEmpty,
  readDraft,
} from "./drawn-draft";

function toStorageKey(lessonId: string): string {
  return `drawn-lesson-draft:${lessonId}`;
}

/** What this device kept of a lesson somebody was changing, after a refresh or on another day. */
export function readKeptDrawnDraft(lessonId: string): DrawnDraft | null {
  const kept = drawnDraftSchema.safeParse(deviceStorage.getJson(toStorageKey(lessonId)));
  return kept.success ? kept.data : null;
}

export function useDrawnDraft({
  detail,
  lessonId,
  started,
}: {
  detail: DrawnDetail;
  lessonId: string;
  started: DrawnDraft;
}) {
  const [typed, setTyped] = useState(started);
  const draft = readDraft(typed, detail);

  function update(change: (draft: DrawnDraft) => DrawnDraft) {
    const next = change(draft);
    setTyped(next);

    if (isDraftEmpty(next)) {
      deviceStorage.remove(toStorageKey(lessonId));
    } else {
      deviceStorage.set(toStorageKey(lessonId), JSON.stringify(next));
    }
  }

  return {
    clear: () => update(() => NO_DRAFT),
    draft,
    isChanged: !isDraftEmpty(draft),
    problems: findProblems(draft, detail),
    update,
  };
}
