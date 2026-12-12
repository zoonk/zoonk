"use client";

import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";
import { useChangeSaveFailed } from "../_components/save-error";
import { ExamOverActions } from "../plan/exam-over-actions";
import { TodayBar } from "./today-bar";
import { useTodayScreen } from "./today-context";

export function TodayExamOver() {
  const { actions } = useTodayScreen();
  const saveFailed = useChangeSaveFailed();
  const [isPending, startTransition] = useTransition();

  const keepStudying = () => {
    startTransition(async () => {
      const { data: saved } = await safeAsync(() => untilNavigation(actions.keepStudying()));

      if (saved === LEFT) {
        return;
      }

      if (!saved) {
        saveFailed();
      }
    });
  };

  return (
    <TodayBar>
      <ExamOverActions
        keeping={isPending}
        onArchive={async () => ((await actions.archiveGoal()) ? "saved" : "failed")}
        onKeepStudying={keepStudying}
      />
    </TodayBar>
  );
}
