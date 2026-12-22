"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { usePageVisit } from "@zoonk/learn/_utils/use-page-visit";
import { safeAsync } from "@zoonk/utils/error";
import { useCallback, useState } from "react";

/** A setting the learner turns on or off where they are. Without `save`, it holds for this page only. */
export function useSavedSwitch({
  initial,
  save,
}: {
  initial: boolean;
  save?: (isOn: boolean) => Promise<boolean>;
}) {
  const [isOn, setIsOn] = useState(initial);
  const [isSaving, setIsSaving] = useState(false);
  const saveFailed = useChangeSaveFailed();
  const { isCurrent, visit } = usePageVisit();

  const change = useCallback(
    async (next: boolean) => {
      setIsOn(next);

      if (!save) {
        return;
      }

      setIsSaving(true);
      const { data: persisted } = await safeAsync(() => save(next));
      setIsSaving(false);

      if (!persisted) {
        setIsOn(isOn);

        if (isCurrent(visit)) {
          saveFailed();
        }
      }
    },
    [isCurrent, isOn, save, saveFailed, visit],
  );

  return { change, isOn, isSaving };
}
