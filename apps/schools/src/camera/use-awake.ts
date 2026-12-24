"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useEffect } from "react";

/** Keeps the screen on, such as while a class answers. A browser that can't just dims as it always does. */
export function useAwake(isOn: boolean) {
  useEffect(() => {
    if (!isOn || !("wakeLock" in navigator)) {
      return;
    }

    let lock: WakeLockSentinel | null = null;
    let isDone = false;

    void safeAsync(() => navigator.wakeLock.request("screen")).then(({ data }) => {
      if (isDone) {
        void data?.release();
      } else {
        lock = data;
      }
    });

    return () => {
      isDone = true;
      void lock?.release();
    };
  }, [isOn]);
}
