"use client";

import { type BrandLessonDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { closeToast } from "@zoonk/ui/components/toast";
import { useLayoutEffect, useRef, useState } from "react";
import { isChanged } from "./draft-checks";
import { type LessonDraft, NO_DRAFT, lessonDraftSchema } from "./draft-schema";
import { settleDraft, startPress } from "./draft-writes";

function toStorageKey(lessonId: string): string {
  return `lesson-draft:${lessonId}`;
}

/** What this device kept of a lesson someone was writing, after a refresh or on another day. */
export function readKeptDraft(lessonId: string): LessonDraft | null {
  const parsed = lessonDraftSchema.safeParse(deviceStorage.getJson(toStorageKey(lessonId)));
  return parsed.success ? parsed.data : null;
}

/** What someone is writing over a lesson, none of it live yet. This device keeps it meanwhile. */
export function useLessonDraft({
  lesson,
  started,
}: {
  lesson: BrandLessonDetail;
  started: LessonDraft;
}) {
  const [draft, setDraft] = useState(started);
  const [discards, setDiscards] = useState(0);
  const latest = useRef({ discards, draft: started, lesson });
  const publishes = useRef(0);
  const offered = useRef<string[]>([]);

  useLayoutEffect(() => {
    latest.current.lesson = lesson;
  }, [lesson]);

  function save(next: LessonDraft) {
    const { current } = latest;
    current.draft = next;
    setDraft(next);

    if (isChanged(next, current.lesson)) {
      deviceStorage.set(toStorageKey(lesson.id), JSON.stringify(next));
    } else {
      deviceStorage.remove(toStorageKey(lesson.id));
    }
  }

  /**
   * What they write from now on is another press than the one they may still wait for. A change asked
   * for before a discard, such as a picture still uploading, went with the rest.
   */
  function update(write: (draft: LessonDraft, lesson: BrandLessonDetail) => LessonDraft) {
    if (latest.current.discards !== discards) {
      return;
    }

    const { draft: before, lesson: now } = latest.current;
    save({ ...write(before, now), requestKey: null });
  }

  /**
   * Asked before a wait: writes only while what it was asked for still says the same and nothing was
   * published meanwhile, so what someone typed stays.
   */
  function waitFor({
    read,
    write,
  }: {
    read: (draft: LessonDraft, lesson: BrandLessonDetail) => string | undefined;
    write: (text: string) => (draft: LessonDraft, lesson: BrandLessonDetail) => LessonDraft;
  }) {
    const asked = read(latest.current.draft, latest.current.lesson);
    const publish = publishes.current;

    return (text: string): boolean => {
      const now = read(latest.current.draft, latest.current.lesson);
      const isCurrent = now === asked && publishes.current === publish;

      if (isCurrent) {
        update(write(text));
      }

      return isCurrent;
    };
  }

  /** What waits for the draft as it is, an answer or an offer to undo, has nothing to go to now. */
  function leaveDraft() {
    publishes.current += 1;
    offered.current.forEach((id) => closeToast(id));
    offered.current = [];
  }

  return {
    discard: () => {
      leaveDraft();
      update(() => NO_DRAFT);
      latest.current.discards += 1;
      setDiscards(latest.current.discards);
    },
    draft,
    isChanged: isChanged(draft, lesson),
    /** A message whose Undo only works until the draft is published. */
    offerUndo: (toastId: string) => offered.current.push(toastId),
    /** The press came to nothing, so the next one is new. */
    refuse: () => save({ ...latest.current.draft, requestKey: null }),
    settle: (pressed: LessonDraft, kept: readonly string[]) =>
      update((current) => settleDraft({ draft: current, kept, pressed })),
    /** The draft as it's sent, kept on this device first, since the answer can get lost. */
    startPress: () => {
      leaveDraft();
      const pressed = startPress(latest.current.draft, latest.current.lesson);
      save(pressed);
      return pressed;
    },
    update,
    waitFor,
  };
}
