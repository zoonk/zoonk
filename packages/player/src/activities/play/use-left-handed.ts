"use client";

import { useSyncExternalStore } from "react";
import { keep, readKept, subscribeToKept } from "../../_utils/kept-on-device";

const LEFT_HANDED = "zoonk:left-handed";

export function useLeftHanded() {
  const isLeftHanded = useSyncExternalStore(
    subscribeToKept,
    () => readKept(LEFT_HANDED) !== null,
    () => false,
  );

  return [
    isLeftHanded,
    (next: boolean) => {
      keep(LEFT_HANDED, next ? "true" : null);
    },
  ] as const;
}
