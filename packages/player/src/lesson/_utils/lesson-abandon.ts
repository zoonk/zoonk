import { type AnalyticsEvent } from "@zoonk/core/analytics/events";
import { type LessonPlayerState } from "../lesson-player-state";

function countWrongInARow(state: LessonPlayerState): number {
  const seen = state.queue.slice(0, state.position + 1).toReversed();
  const latestFirst = seen.filter((stepId, index) => seen.indexOf(stepId) === index);

  const verdicts = latestFirst.flatMap((stepId) => {
    const result = state.results[stepId];
    return result?.checked && stepId in state.firstVerdicts ? [result.isCorrect] : [];
  });

  const firstRight = verdicts.indexOf(true);
  return firstRight === -1 ? verdicts.length : firstRight;
}

export function getAbandonEvent(state: LessonPlayerState): AnalyticsEvent | null {
  if (state.run.status !== "started" || state.phase === "completed") {
    return null;
  }

  const stepId = state.queue[state.position];
  const step = stepId ? state.steps[stepId] : undefined;
  const isOnMap = state.phase === "map";

  return {
    name: "Activity Abandoned",
    properties: {
      lesson_id: state.lessonId,
      run_id: state.run.runId,
      screen: isOnMap ? state.queue.length + 1 : state.position + 1,
      step_kind: isOnMap ? "map" : (step?.kind ?? "unknown"),
      wrong_in_a_row: countWrongInARow(state),
    },
  };
}
