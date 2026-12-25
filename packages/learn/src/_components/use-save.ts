"use client";

import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useState, useTransition } from "react";

/** A save whose card or row says itself when it failed; `useOptimisticSave` says it in a toast. */
export function useSave() {
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function save<T>(action: () => Promise<T | false | null>, onSaved?: (result: T) => void) {
    setFailed(false);

    startTransition(async () => {
      const { data } = await safeAsync(() => untilNavigation(action()));

      if (data === LEFT) {
        return;
      }

      // Updates after an `await` join the transition only when started in one again.
      startTransition(() => {
        setFailed(!data);

        if (data) {
          onSaved?.(data);
        }
      });
    });
  }

  return { failed, isPending, save };
}
