"use client";

import { useRouter } from "@/i18n/navigation";
import { type GoalShownStop } from "@/lib/session/read-stop-skip";
import { useSkipStop } from "@/lib/session/use-stop-taps";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { StudyBlockSkipContext, getSkipNoun } from "@zoonk/learn/session/study-block-skip-menu";
import { safeAsync } from "@zoonk/utils/error";
import { untilNavigation } from "@zoonk/utils/page-visit";
import { type ReactNode, useCallback } from "react";

/** A task's own way to skip its stop, in its menu; it goes back to Today, or tells the set it ended. */
export function TaskStudyBlockSkip({
  children,
  offer = null,
}: {
  children: ReactNode;
  offer?: GoalShownStop | null;
}) {
  const router = useRouter();
  const saveFailed = useChangeSaveFailed();
  const toToday = useCallback(() => router.replace("/today"), [router]);
  const skipStop = useSkipStop({ onNext: toToday, surface: "task" });

  return (
    <StudyBlockSkipContext
      value={
        offer && {
          noun: getSkipNoun(offer.stop),
          skip: async (beforeSkip) => {
            const { data: ready } = beforeSkip
              ? await safeAsync(() => untilNavigation(beforeSkip()))
              : { data: true };

            if (ready !== true) {
              return;
            }

            const { data: skipped } = await safeAsync(() => skipStop(offer));

            if (!skipped) {
              saveFailed();
            }
          },
        }
      }
    >
      {children}
    </StudyBlockSkipContext>
  );
}
