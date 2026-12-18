import { type LessonPlayerState } from "../lesson-player-state";
import { isAtEnd } from "./lesson-end";
import { showPosition } from "./lesson-flow";
import { arrangeQueue, getLinkedStepIds } from "./lesson-steps";

type LessonOrderValue = LessonPlayerState["order"]["current"];

function otherOrder(order: LessonOrderValue): LessonOrderValue {
  return order === "tryFirst" ? "explainFirst" : "tryFirst";
}

/** Where switching the order starts: the screen in play, or the one after a screen showing its result. */
function getSwitchStart(state: LessonPlayerState): number {
  return state.position + (state.phase === "playing" ? 0 : 1);
}

function getRemainingInOrder(state: LessonPlayerState) {
  const start = getSwitchStart(state);
  const remaining = state.queue.slice(start);
  const order = otherOrder(state.order.current);

  return {
    order,
    remaining,
    start,
    switched: arrangeQueue({ ids: remaining, order, steps: state.steps }),
  };
}

/** The menu offers the other order only while switching would move a screen still ahead. */
function canSwitchOrder(state: LessonPlayerState): boolean {
  if (
    !state.order.linked ||
    state.quickCheck ||
    isAtEnd(state) ||
    (state.phase !== "playing" && state.phase !== "feedback")
  ) {
    return false;
  }

  const { remaining, switched } = getRemainingInOrder(state);
  return switched.some((id, index) => id !== remaining[index]);
}

/**
 * Reorders the screens from the current one in the other order, without marking anything as
 * helped: reading an explanation first never changes how an answer counts.
 */
export function switchOrder(state: LessonPlayerState): LessonPlayerState {
  if (!canSwitchOrder(state)) {
    return state;
  }

  const { order, start, switched } = getRemainingInOrder(state);
  const answered = Object.keys(state.results).length > 0;

  const next: LessonPlayerState = {
    ...state,
    order: {
      ...state.order,
      current: order,
      early: answered ? state.order.early : order,
      late: state.order.late || answered,
      noticeOwed: false,
    },
    queue: [...state.queue.slice(0, start), ...switched],
  };

  return start === state.position ? showPosition(next, state.position) : next;
}

/**
 * What the completion reports: undefined for a lesson the order can't move or the quick check
 * took over; the early switch the learner kept to the end; else null.
 */
export function getOrderOverride(
  order: LessonPlayerState["order"],
): LessonPlayerState["order"]["current"] | null | undefined {
  if (!order.linked || order.forced) {
    return undefined;
  }

  const kept = !order.late && order.early === order.current && order.current !== order.goal;
  return kept ? order.current : null;
}

/** The first screen the order moves, where the line about the app's change shows. */
export function getOrderNoticeStepId(state: LessonPlayerState): string | null {
  if (!state.order.noticeOwed) {
    return null;
  }

  const linked = getLinkedStepIds({ ids: state.queue, steps: state.steps });
  return state.queue.find((id) => linked.has(id)) ?? null;
}

/** The order the menu offers for the rest of the lesson, or null when switching moves nothing. */
export function getOtherOrder(state: LessonPlayerState): LessonOrderValue | null {
  return canSwitchOrder(state) ? otherOrder(state.order.current) : null;
}
