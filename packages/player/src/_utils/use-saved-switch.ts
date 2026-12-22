"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { usePageVisit } from "@zoonk/learn/_utils/use-page-visit";
import { safeAsync } from "@zoonk/utils/error";
import { useCallback, useState } from "react";
import { type LessonPlayerAdapters } from "./lesson-player-types";

export function useLessonSounds({
  saveSounds,
  soundsEnabled,
}: {
  saveSounds: LessonPlayerAdapters["saveSounds"];
  soundsEnabled: boolean;
}) {
  const [sounds, setSounds] = useState(soundsEnabled);
  const [savingSounds, setSavingSounds] = useState(false);
  const saveFailed = useChangeSaveFailed();
  const { isCurrent, visit } = usePageVisit();

  const setSoundsEnabled = useCallback(
    async (enabled: boolean) => {
      setSounds(enabled);

      if (!saveSounds) {
        return;
      }

      setSavingSounds(true);
      const { data: persisted } = await safeAsync(() => saveSounds(enabled));
      setSavingSounds(false);

      if (!persisted) {
        setSounds(sounds);

        if (isCurrent(visit)) {
          saveFailed();
        }
      }
    },
    [isCurrent, saveFailed, saveSounds, sounds, visit],
  );

  return { savingSounds, setSoundsEnabled, sounds };
}
