"use client";

import { useOptimisticSave } from "../_utils/use-optimistic-save";
import { ExamOverActions } from "../plan/exam-over-actions";
import { TodayBar } from "./today-bar";
import { useTodayScreen } from "./today-context";

export function TodayExamOver() {
  const { actions } = useTodayScreen();
  const { isPending, run } = useOptimisticSave();

  return (
    <TodayBar>
      <ExamOverActions
        keeping={isPending}
        onArchive={async () => ((await actions.archiveGoal()) ? "saved" : "failed")}
        onKeepStudying={() => run(null, actions.keepStudying)}
      />
    </TodayBar>
  );
}
