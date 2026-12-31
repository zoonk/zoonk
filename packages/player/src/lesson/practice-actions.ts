import { type Dispatch } from "react";
import { type LessonPlayerActions } from "./lesson-player-context";
import { type LessonPlayerAction } from "./lesson-player-state";
import { type LessonPlayerAdapters } from "./lesson-player-types";
import { type useLessonRun } from "./use-lesson-run";

export function practiceActions({
  adapters,
  dispatch,
  ensureRun,
  startOnce,
}: {
  adapters: LessonPlayerAdapters;
  dispatch: Dispatch<LessonPlayerAction>;
  ensureRun: ReturnType<typeof useLessonRun>["ensureRun"];
  startOnce: () => void;
}): Pick<LessonPlayerActions, "deferPractice" | "editPractice" | "hintShown" | "uploadSketch"> {
  return {
    deferPractice: (stepId) => {
      dispatch({ stepId, type: "checkStarted" });

      void ensureRun()
        .then(
          (run) =>
            run &&
            adapters.checkStep({
              answer: { answer: { kind: "assignment", pairs: {} }, kind: "activity" },
              attemptId: crypto.randomUUID(),
              durationMs: 0,
              practiceAction: "defer",
              runId: run.runId,
              stepId,
              usedHelp: false,
            }),
        )
        .catch(() => null)
        .then((outcome) => {
          if (outcome?.status === "checked" && outcome.result.practiceStatus === "deferred") {
            dispatch({ stepId, type: "practiceDeferred" });
          } else {
            dispatch({ stepId, type: "checkFailed" });
          }
        });
    },
    editPractice: (stepId, key, value, waits) => {
      startOnce();
      dispatch({ key, stepId, type: "practiceEdited", value, waits });
    },
    hintShown: (stepId, shown) => {
      if (shown) {
        startOnce();
      }

      dispatch({ shown, stepId, type: "hintShown" });
    },
    uploadSketch: async ({ file, stepId, reopened }) => {
      const run = reopened ? { runId: reopened } : await ensureRun();

      return run && adapters.uploadSketch
        ? adapters.uploadSketch({ file, runId: run.runId, stepId })
        : null;
    },
  };
}
