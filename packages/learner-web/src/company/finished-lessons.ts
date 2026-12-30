"use client";

import { deviceStorage, subscribeToDeviceStorage } from "@zoonk/learn/_utils/device-storage";
import { useMemo, useSyncExternalStore } from "react";

/** The lessons of companies' pages someone finished here. Only this device knows, account or not. */
const KEY = "zoonk-page-lessons-finished";

/** Far more than anyone finishes, so what a device keeps never grows without end. */
const MOST = 500;

const listeners = new Set<() => void>();

const read = () => deviceStorage.get(KEY) ?? "";
const readOnServer = () => "";
const toIds = (kept: string) => kept.split(",").filter(Boolean);

function subscribe(listener: () => void): () => void {
  const unsubscribe = subscribeToDeviceStorage(listener);
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
    unsubscribe();
  };
}

export function keepFinishedLesson(lessonId: string): void {
  const others = toIds(read()).filter((id) => id !== lessonId);
  deviceStorage.set(KEY, [...others, lessonId].slice(-MOST).join(","));
  listeners.forEach((listener) => listener());
}

/** None in the server's HTML, which is the same for everyone. */
export function useFinishedLessons(): ReadonlySet<string> {
  const kept = useSyncExternalStore(subscribe, read, readOnServer);
  return useMemo(() => new Set(toIds(kept)), [kept]);
}
