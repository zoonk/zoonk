"use client";

import { isUuid } from "@zoonk/utils/uuid";
import { useSyncExternalStore } from "react";
import { deviceStorage } from "../_utils/device-storage";
import { type MindMapPlace, type MindMapTab } from "./_utils/mind-map-urls";

type ResumeKey = { blockId: string } | { goalId: string; view: MindMapTab };

const SEPARATOR = "/";
const BEFORE_HYDRATION = Symbol("before hydration");

const listeners = new Set<() => void>();

function storageKey(key: ResumeKey): string {
  return "blockId" in key
    ? `zoonk:mind-maps:review:${key.blockId}`
    : `zoonk:mind-maps:resume:${key.goalId}:${key.view}`;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function parsePlace(stored: string | null): MindMapPlace | null {
  const [chapterId, lessonId] = stored?.split(SEPARATOR) ?? [];

  if (!chapterId || !isUuid(chapterId)) {
    return null;
  }

  return { chapterId, lessonId: lessonId && isUuid(lessonId) ? lessonId : null };
}

/** Null clears it, as finishing a deck does, so the next study starts from its first map. */
export function keepMindMapPlace(key: ResumeKey, place: MindMapPlace | null) {
  if (place) {
    const parts = [place.chapterId, ...(place.lessonId ? [place.lessonId] : [])];
    deviceStorage.set(storageKey(key), parts.join(SEPARATOR));
  } else {
    deviceStorage.remove(storageKey(key));
  }

  listeners.forEach((notify) => notify());
}

/** The place on this device, undefined before hydration and null when no place is saved. */
export function useMindMapPlace(key: ResumeKey): MindMapPlace | null | undefined {
  const stored = useSyncExternalStore<string | null | typeof BEFORE_HYDRATION>(
    subscribe,
    () => deviceStorage.get(storageKey(key)),
    () => BEFORE_HYDRATION,
  );

  return stored === BEFORE_HYDRATION ? undefined : parsePlace(stored);
}
