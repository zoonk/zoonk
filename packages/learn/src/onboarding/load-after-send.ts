"use client";

import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { createSharedImport } from "@zoonk/utils/shared-import";
import { useEffect, useSyncExternalStore } from "react";
import {
  type MaterialIntentScreen,
  type MaterialQuestions,
  type ReadDraft,
} from "./after-send-screens";

export type AfterSendScreens = {
  MaterialIntentScreen: typeof MaterialIntentScreen;
  MaterialQuestions: typeof MaterialQuestions;
  ReadDraft: typeof ReadDraft;
};

type AfterSendState = { failed: boolean; screens: AfterSendScreens | null };

const importScreens = createSharedImport<AfterSendScreens>();
const listeners = new Set<() => void>();
let current: AfterSendState = { failed: false, screens: null };

function update(next: AfterSendState) {
  current = next;

  for (const listener of listeners) {
    listener();
  }
}

/** A page that opens on one of these screens hands them over before it hydrates, so it never waits for them. */
export function provideAfterSendScreens(screens: AfterSendScreens) {
  if (!current.screens) {
    update({ failed: false, screens });
  }
}

function importAfterSend() {
  return importScreens(() => import("./after-send-screens"));
}

/** A screen that needs them now: a failure shows, so the learner can try again. */
export async function loadAfterSend() {
  if (current.failed) {
    update({ failed: false, screens: null });
  }

  try {
    provideAfterSendScreens(await importAfterSend());
  } catch {
    update({ failed: true, screens: null });
  }
}

/** Runs `show` once the screens are in, even when they arrive only on a later try. */
export function showAfterSend(show: () => void) {
  void importAfterSend().then(
    (screens) => {
      provideAfterSendScreens(screens);
      show();
    },
    () => {
      const unsubscribe = subscribe(() => {
        if (current.screens) {
          unsubscribe();
          show();
        }
      });
    },
  );
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function getCurrent() {
  return current;
}

export function useAfterSendScreens() {
  return useSyncExternalStore(subscribe, getCurrent, getCurrent);
}

/** A read can come back within a second of its send, so its screens load before the learner sends. */
export function usePreloadAfterSend() {
  useEffect(() => {
    void afterPageLoad()
      .then(importAfterSend)
      .then(provideAfterSendScreens, () => null);
  }, []);
}
