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

const importScreens = createSharedImport<AfterSendScreens>();
const listeners = new Set<() => void>();
let loaded: AfterSendScreens | null = null;

/** A page that opens on one of these screens hands them over before it hydrates, so it never waits for them. */
export function provideAfterSendScreens(screens: AfterSendScreens) {
  if (loaded) {
    return;
  }

  loaded = screens;

  for (const listener of listeners) {
    listener();
  }
}

export async function loadAfterSend() {
  provideAfterSendScreens(await importScreens(() => import("./after-send-screens")));
}

/** Runs `show` once the screens are in, so a screen never opens without them. */
export function showAfterSend(show: () => void) {
  void loadAfterSend().then(show, () => null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function getLoaded() {
  return loaded;
}

export function useAfterSendScreens() {
  return useSyncExternalStore(subscribe, getLoaded, getLoaded);
}

/** A read can come back within a second of its send, so its screens load before the learner sends. */
export function usePreloadAfterSend() {
  useEffect(() => {
    void afterPageLoad()
      .then(loadAfterSend)
      .catch(() => null);
  }, []);
}
