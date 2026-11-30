"use client";

import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { trackEvent } from "@zoonk/core/analytics/client";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useRef } from "react";
import { type StudyBlockSkip } from "./study-block-skip";
import { setStudyBlockSkippedAction } from "./study-block-skip-action";
import { answerHere, stayingHere } from "./tap-answer";
import { getCurrentLocation } from "./use-study-navigation";

type Surface = "today" | "nextStop" | "task";

export function useSetStudyBlockSkipped(surface: Surface) {
  const router = useRouter();
  const saveFailed = useChangeSaveFailed();
  const sending = useRef(false);

  return async (
    { kind, skip, skipRevision, target }: StudyBlockSkip,
    beforeSkip?: () => Promise<boolean>,
  ) => {
    if (!skip || sending.current) {
      return;
    }

    const here = stayingHere();
    const skipped = skip === "offer";
    sending.current = true;

    try {
      if (beforeSkip) {
        const { data: saved } = await safeAsync(beforeSkip);

        if (!saved || !(await here())) {
          return;
        }
      }

      const result = await answerHere(
        noteAppWrite(
          setStudyBlockSkippedAction({
            skipRevision,
            skipped,
            target,
            timeZone: getLocalTimeZone(),
          }),
        ),
        here,
      );

      if (result === "failed") {
        saveFailed();
        return;
      }

      if (result === "left") {
        return;
      }

      const { status } = result.answer;
      const applied = status === "applied" || status === "settled";

      if (applied) {
        trackEvent({
          name: skipped ? "Study Block Skipped" : "Study Block Put Back",
          properties: { block_kind: kind, surface },
        });
      }

      if (surface === "task" && applied) {
        router.replace("/today");
        return;
      }

      if (surface === "nextStop" && target.goalId) {
        const href = `/session?goal=${target.goalId}&afterSkip=1` as const;

        if (getCurrentLocation() !== href) {
          router.replace(href);
          return;
        }
      }

      router.refresh();
    } finally {
      sending.current = false;
    }
  };
}
