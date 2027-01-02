"use client";

import { type DrawnDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { useEffect, useState } from "react";
import {
  type DrawnDraft,
  NO_DRAFT,
  drawnDraftSchema,
  findProblems,
  isDraftEmpty,
} from "./drawn-draft";
import { moveDraft, toDraftLesson } from "./move-draft";

function toStorageKey(lessonId: string): string {
  return `drawn-lesson-draft:${lessonId}`;
}

/** What this device kept of a lesson somebody was changing, after a refresh or on another day. */
export function readKeptDrawnDraft(lessonId: string): DrawnDraft | null {
  const kept = drawnDraftSchema.safeParse(deviceStorage.getJson(toStorageKey(lessonId)));
  return kept.success ? kept.data : null;
}

function keepDraft(lessonId: string, draft: DrawnDraft): void {
  if (isDraftEmpty(draft)) {
    deviceStorage.remove(toStorageKey(lessonId));
  } else {
    deviceStorage.set(toStorageKey(lessonId), JSON.stringify(draft));
  }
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
  const [lost, setLost] = useState(0);
  const moved = moveDraft(typed, detail);
  const { draft } = moved;

  // Somebody published since. What's left of the draft is on the lesson as it is now, and is kept as that.
  if (draft !== typed) {
    setTyped(draft);
    setLost(lost + moved.lost);
  }

  useEffect(() => {
    if (typed !== started) {
      keepDraft(lessonId, typed);
    }
  }, [lessonId, started, typed]);

  function update(change: (draft: DrawnDraft) => DrawnDraft) {
    setTyped({ ...change(draft), from: toDraftLesson(detail) });
  }

  return {
    clear: () => {
      setTyped({ ...NO_DRAFT });
      setLost(0);
    },
    draft,
    isChanged: !isDraftEmpty(draft),
    /** How many of their changes had no place left after somebody else's. */
    lost,
    problems: findProblems(draft, detail),
    update,
  };
}
