"use client";

import { useSyncExternalStore } from "react";
import { deviceStorage, subscribeToDeviceStorage } from "../_utils/device-storage";
import { keptDraftKey, parseKeptDraft } from "./writing-draft-choice";

export function useDeviceDraft(blockId: string | undefined) {
  const raw = useSyncExternalStore(
    subscribeToDeviceStorage,
    () => (blockId ? deviceStorage.get(keptDraftKey(blockId)) : null),
    () => null,
  );

  return { kept: parseKeptDraft(raw), raw };
}
