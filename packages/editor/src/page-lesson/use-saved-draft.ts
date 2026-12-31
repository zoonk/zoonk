"use client";

import {
  type DraftPicture,
  type DraftScreen,
  type LessonDraft,
  lessonDraftSchema,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import {
  type TheirWords,
  isSameDraft,
  mergeDraft,
} from "@zoonk/core/brands/lesson-drafts/merge-draft";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { z } from "zod";
import { usePageLessonActions } from "./page-lesson-actions";

/** Long enough that a word being typed isn't a save of its own. */
const PAUSE_MS = 700;
const TRY_AGAIN_MS = 5000;

const keptSchema = z.object({ draft: lessonDraftSchema, was: lessonDraftSchema });

const toStorageKey = (id: string) => `page-lesson:${id}`;

export type KeptDraft = z.infer<typeof keptSchema>;

/** What this device wrote and couldn't send, after a refresh or a day later. */
export function readKept(id: string): KeptDraft | null {
  return keptSchema.safeParse(deviceStorage.getJson(toStorageKey(id))).data ?? null;
}

/** For a draft that's thrown away, whose last words may not have been sent. */
export function forgetKept(id: string): void {
  deviceStorage.remove(toStorageKey(id));
}

const isAt = (one: TheirWords, path: readonly string[]) => one.path.join("/") === path.join("/");

type Problem = "offline" | "subscriptionNeeded" | null;

/**
 * A lesson as someone writes it. Every change is saved for the team a moment after it's made, and
 * this device keeps what hasn't got there yet. What a colleague saved meanwhile comes back with it.
 */
export function useSavedDraft({
  id,
  onPictures,
  started,
}: {
  id: string;
  onPictures: (pictures: readonly DraftPicture[]) => void;
  /** Two of the same, unless this device kept something it couldn't send. */
  started: KeptDraft;
}) {
  const actions = usePageLessonActions();
  const [draft, setDraft] = useState(started.draft);
  const [theirs, setTheirs] = useState<readonly TheirWords[]>([]);
  const [problem, setProblem] = useState<Problem>(null);
  const latest = useRef(started);
  const running = useRef<Promise<LessonDraft | null> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** What this tab keeps, or came back to. Another tab's own stays until that one sends it. */
  const kept = useRef(isSameDraft(started.draft, started.was) ? null : started.draft);
  const isGone = useRef(false);

  function show(next: LessonDraft) {
    latest.current = { ...latest.current, draft: next };
    setDraft(next);
  }

  function keep() {
    const { draft: now, was } = latest.current;

    if (!isSameDraft(now, was)) {
      kept.current = now;
      deviceStorage.set(toStorageKey(id), JSON.stringify({ draft: now, was }));
      return;
    }

    const found = kept.current && readKept(id);

    if (kept.current && found && isSameDraft(found.draft, kept.current)) {
      deviceStorage.remove(toStorageKey(id));
    }

    kept.current = null;
  }

  /**
   * Sends what's new, and again while someone goes on writing. Answers what's saved then, or null
   * once it can't be.
   */
  async function send(isAsking = false): Promise<LessonDraft | null> {
    const { draft: sent, was } = latest.current;

    if (isSameDraft(sent, was) && !isAsking) {
      return was;
    }

    const { data } = await safeAsync(() => actions.save({ draft: sent, id, was }));

    if (data?.status !== "saved") {
      setProblem(data?.status === "subscriptionNeeded" ? "subscriptionNeeded" : "offline");
      return null;
    }

    setProblem(null);
    onPictures(data.pictures);

    // What was typed while it was on its way is over what was sent.
    const { draft: joined } = mergeDraft({
      mine: latest.current.draft,
      theirs: data.draft,
      was: sent,
    });

    latest.current = { ...latest.current, was: data.draft };

    if (!isSameDraft(joined, latest.current.draft)) {
      show(joined);
    }

    if (data.theirs.length > 0) {
      setTheirs((current) => [
        ...current.filter((one) => !data.theirs.some((other) => isAt(one, other.path))),
        ...data.theirs,
      ]);
    }

    keep();
    return send();
  }

  /** Everything written so far is in what it answers, which is null when it couldn't be saved. */
  async function flush(isAsking = false): Promise<LessonDraft | null> {
    clearTimeout(timer.current);

    if (running.current) {
      await running.current;
    }

    const sending = send(isAsking);
    running.current = sending;
    const saved = await sending;
    running.current = null;

    // Once they leave, this device keeps it for when they're back.
    if (!saved && !isGone.current) {
      timer.current = setTimeout(() => void flush(), TRY_AGAIN_MS);
    }

    return saved;
  }

  function update(write: (draft: LessonDraft) => LessonDraft) {
    show(write(latest.current.draft));
    keep();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), PAUSE_MS);
  }

  const comeBack = useEffectEvent(() => {
    if (document.visibilityState === "visible") {
      void flush(true);
    }
  });

  const sendNow = useEffectEvent(() => void flush());

  useEffect(() => {
    isGone.current = false;
    sendNow();
    // A colleague may have gone on with it while this tab was away.
    document.addEventListener("visibilitychange", comeBack);

    return () => {
      document.removeEventListener("visibilitychange", comeBack);
      isGone.current = true;
      sendNow();
    };
  }, []);

  function edit(change: Partial<Omit<LessonDraft, "screens">>) {
    update((now) => ({ ...now, ...change }));
  }

  function editScreen(screenId: string, write: (screen: DraftScreen) => DraftScreen) {
    update((now) => ({
      ...now,
      screens: now.screens.map((screen) => (screen.id === screenId ? write(screen) : screen)),
    }));
  }

  return {
    draft,
    edit,
    editScreen,
    flush,
    problem,
    /** What a colleague wrote in the place this path names, and what forgets it. */
    theirsAt: (...path: string[]) => {
      const found = theirs.find((one) => isAt(one, path));

      return (
        found && {
          forget: () => setTheirs((current) => current.filter((one) => one !== found)),
          words: found.words,
        }
      );
    },
    update,
  };
}

export type WrittenDraft = ReturnType<typeof useSavedDraft>;
