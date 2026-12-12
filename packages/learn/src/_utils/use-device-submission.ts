"use client";

import { parseJsonOrNull } from "@zoonk/utils/json";
import { useSyncExternalStore } from "react";
import { deviceStorage, subscribeToDeviceStorage } from "./device-storage";

export function useDeviceSubmission(key: string) {
  const raw = useSyncExternalStore(
    subscribeToDeviceStorage,
    () => deviceStorage.get(key),
    () => null,
  );

  return raw ? parseJsonOrNull(raw) : null;
}
