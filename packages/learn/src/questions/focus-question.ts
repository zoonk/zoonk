import { isFocusLost } from "../_utils/is-focus-lost";
import { usesOnScreenKeyboard } from "./answer-field";

export const QUESTION_FOCUS_CLASS =
  "focus-visible:outline-ring/50 rounded-sm outline-none focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-solid";

const ANSWER = [
  "[data-slot=answer-option]",
  "[data-slot=match-entry]",
  "[data-slot=activity-sortable-list] button",
  "input:not([type=hidden])",
  "textarea",
].join(", ");

const FOCUS_RING = 3;

function fitsAboveBar(answer: HTMLElement) {
  const bar = document.querySelector<HTMLElement>("[data-slot=bottom-bar]");

  return (
    answer.getBoundingClientRect().bottom + FOCUS_RING <=
    window.innerHeight - (bar?.offsetHeight ?? 0)
  );
}

function focusFirstAnswer(question: HTMLElement) {
  const active = document.activeElement;
  const answer = question.querySelector<HTMLElement>(ANSWER);

  if (
    active !== answer &&
    !isFocusLost(active) &&
    !active?.matches("[data-enter], [data-slot=task-frame-body], [data-slot=bottom-bar]")
  ) {
    return;
  }

  const opensKeyboard = answer?.matches("input, textarea") && usesOnScreenKeyboard();

  if (answer && !opensKeyboard && fitsAboveBar(answer)) {
    answer.focus({ preventScroll: true });
    return;
  }

  const prompt = question.querySelector<HTMLElement>(
    "[data-slot=item-text], [data-slot=question-title], h2",
  );

  if (prompt) {
    prompt.tabIndex = -1;
    prompt.focus({ preventScroll: true });
  }
}

/** Wait for the new action row and the scroll back to the prompt before measuring the first answer. */
export function focusQuestion(question: HTMLElement | null) {
  if (!question) {
    return;
  }

  const frame = requestAnimationFrame(() => focusFirstAnswer(question));
  return () => cancelAnimationFrame(frame);
}
