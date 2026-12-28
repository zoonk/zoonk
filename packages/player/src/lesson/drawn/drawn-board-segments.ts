import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { type DrawnBoardStep } from "../_utils/drawn-steps";
import { exerciseDraft } from "../_utils/lesson-place";
import { type LessonPlayerState } from "../lesson-player-state";
import {
  BOARD_WORK_KEY,
  NOTHING_TAPPED,
  boardProgressSchema,
  reopenBoard,
} from "./drawn-board-state";

function getMade(state: LessonPlayerState, stepId: string) {
  const work = exerciseDraft(state, stepId)?.work?.[BOARD_WORK_KEY];
  return boardProgressSchema.safeParse(parseJsonOrNull(work ?? "null")).data ?? NOTHING_TAPPED;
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
  const isCurrent = segment === "current";
  const sent = getSentTaps(state, step.id);

  const made = isCurrent && !sent ? reopenBoard(getMade(state, step.id), drawn.asks.length) : null;

  const landed = made?.landed ?? drawn.asks.length;
  const taps = sent ?? made?.firstTaps;

  return drawn.asks.map(({ itemId }, index) => {
    if (segment === "ahead" || !taps || index >= landed) {
      return isCurrent && index > landed ? "ahead" : segment;
    }

    const home = items.find(({ id }) => id === itemId)?.groupId;
    return taps[itemId] === home ? "right" : "wrong";
  });
}
