"use client";

import { useSyncExternalStore } from "react";
import { deviceStorage } from "../_utils/device-storage";
import { type MindMapPlace, type MindMapTab, readMindMapPlace } from "./_utils/mind-map-urls";

type ResumeKey = { goalId: string; view: MindMapTab };

const SEPARATOR = "/";
const BEFORE_HYDRATION = Symbol("before hydration");

const listeners = new Set<() => void>();

function storageKey(key: ResumeKey): string {
  return `zoonk:mind-maps:resume:${key.goalId}:${key.view}`;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function parsePlace(stored: string | null): MindMapPlace | null {
  const [chapterId, lessonId] = stored?.split(SEPARATOR) ?? [];
  return readMindMapPlace({ at: chapterId, lesson: lessonId });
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
