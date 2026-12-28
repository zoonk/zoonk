import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { type DrawnBoardStep } from "../_utils/drawn-steps";
import { exerciseDraft } from "../_utils/lesson-place";
import { type LessonPlayerState } from "../lesson-player-state";
import { BOARD_WORK_KEY, boardProgressSchema } from "./drawn-board-state";

function getMade(state: LessonPlayerState, stepId: string) {
  const work = exerciseDraft(state, stepId)?.work?.[BOARD_WORK_KEY];
  return boardProgressSchema.safeParse(parseJsonOrNull(work ?? "null")).data;
}

function getSentTaps(state: LessonPlayerState, stepId: string) {
  const answer = state.answers[stepId];

  return answer?.kind === "activity" && answer.answer.kind === "assignment"
    ? answer.answer.pairs
    : null;
}

/** Each situation is a question of its own, so it has a segment of its own, judged by its first tap. */
export function getBoardSegments({
  segment,
  state,
  step,
}: {
  segment: TaskSegment;
  state: LessonPlayerState;
  step: DrawnBoardStep;
}): TaskSegment[] {
  const { drawn, items } = step.content.fields;
  const made = getMade(state, step.id);
  const isCurrent = segment === "current";
  const landed = isCurrent ? (made?.landed ?? 0) : drawn.asks.length;
  const taps = isCurrent ? made?.firstTaps : getSentTaps(state, step.id);

  return drawn.asks.map(({ itemId }, index) => {
    if (segment === "ahead" || !taps || index >= landed) {
      return isCurrent && index > landed ? "ahead" : segment;
    }

    const home = items.find(({ id }) => id === itemId)?.groupId;
    return taps[itemId] === home ? "right" : "wrong";
  });
}
