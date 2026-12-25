"use client";

import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useTransition } from "react";
import { useChangeSaveFailed } from "../_components/save-error";

/**
 * A save that fails says so in a toast, so nothing on the screen moves to make room for it.
 * `onSaved` is for a save whose form stays on the screen, which has to say it went through.
 */
export function useOptimisticSave() {
  const saveFailed = useChangeSaveFailed();
  const [isPending, startTransition] = useTransition();

  const run = <T extends boolean | object>(
    update: (() => void) | null,
    save: () => Promise<T | null>,
    onSaved?: (saved: T) => void,
  ) => {
    startTransition(async () => {
      update?.();
      const { data: saved } = await safeAsync(() => untilNavigation(save()));

      if (saved === LEFT) {
        return;
      }

      if (saved) {
        onSaved?.(saved);
      } else {
        saveFailed();
      }
    });
  };

  return { isPending, run };
}
