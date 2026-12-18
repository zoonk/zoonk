"use client";

import { useState } from "react";
import { tabStorage } from "../../_utils/device-storage";

const KEY = "zoonk:onboarding-buddy-kept";

/**
 * The draft whose buddy was picked: kept for the tab, since saving the buddy reads the page again,
 * and a reload goes on to the overview too.
 */
export function useBuddyKept(draftId: string | null): { keep: () => void; kept: boolean } {
  const [keptFor, setKeptFor] = useState(() => tabStorage.get(KEY));

  return {
    keep: () => {
      if (draftId) {
        tabStorage.set(KEY, draftId);
        setKeptFor(draftId);
      }
    },
    kept: draftId !== null && keptFor === draftId,
  };
}
