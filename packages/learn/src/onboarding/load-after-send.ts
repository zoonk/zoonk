"use client";

import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { createSharedImport } from "@zoonk/utils/shared-import";
import { useEffect } from "react";
import {
  type MaterialIntentScreen,
  type MaterialQuestions,
  type ReadDraft,
} from "./after-send-screens";

const importAfterSend = createSharedImport<{
  MaterialIntentScreen: typeof MaterialIntentScreen;
  MaterialQuestions: typeof MaterialQuestions;
  ReadDraft: typeof ReadDraft;
}>();

export function loadAfterSend() {
  return importAfterSend(() => import("./after-send-screens"));
}

/** A read can come back within a second of its send, so its screens load before the learner sends. */
export function usePreloadAfterSend() {
  useEffect(() => {
    void afterPageLoad()
      .then(loadAfterSend)
      .catch(() => null);
  }, []);
}
