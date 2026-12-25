"use client";

import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useChangeSaveFailed } from "../_components/save-error";

/** Saves for `EditTextDialog`'s `onSave`: false has already said so, and a throw is the dialog's to say. */
export function useSheetSave() {
  const saveFailed = useChangeSaveFailed();

  return async (save: () => Promise<boolean>): Promise<boolean> => {
    const saved = await untilNavigation(save());

    if (saved === LEFT) {
      return false;
    }

    if (!saved) {
      saveFailed();
    }

    return saved;
  };
}
