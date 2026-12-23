"use client";

import { type BrandLessonDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { closeToast } from "@zoonk/ui/components/toast";
import { useLayoutEffect, useRef, useState } from "react";
import { isChanged } from "./draft-checks";
import { type LessonDraft, NO_DRAFT, lessonDraftSchema } from "./draft-schema";
import { settleDraft } from "./draft-writes";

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
  const latest = useRef({ draft: started, lesson });
  const publishes = useRef(0);
  const offered = useRef<string[]>([]);

  useLayoutEffect(() => {
    latest.current.lesson = lesson;
  }, [lesson]);

  function update(write: (draft: LessonDraft, lesson: BrandLessonDetail) => LessonDraft) {
    const { current } = latest;
    const next = write(current.draft, current.lesson);
    current.draft = next;
    setDraft(next);

    if (isChanged(next, current.lesson)) {
      deviceStorage.set(toStorageKey(lesson.id), JSON.stringify(next));
    } else {
      deviceStorage.remove(toStorageKey(lesson.id));
    }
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
    },
    draft,
    isChanged: isChanged(draft, lesson),
    /** A message whose Undo only works until the draft is published. */
    offerUndo: (toastId: string) => offered.current.push(toastId),
    settle: (kept: readonly string[]) =>
      update((current, { screens }) => settleDraft({ draft: current, kept, screens })),
    startPublish: leaveDraft,
    update,
    waitFor,
  };
}
