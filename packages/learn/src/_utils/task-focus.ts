import { firstTaskControl } from "./first-task-control";

/** Never one Enter must not press (`enter="off"`), since focus there would let Enter press it. */
const MAIN_ACTION_SELECTOR =
  "[data-enter]:not([data-enter='off'], :disabled, [aria-disabled='true'])";

export function getTaskMainAction(): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>(MAIN_ACTION_SELECTOR)].find(
      (action) => action.getClientRects().length > 0,
    ) ?? null
  );
}

/**
 * In a task's header, a closed "…" sends focus to the task's main action when it can be pressed,
 * or to the task's body: left on "…", Enter would open the menu again when the learner means "go
 * on". Anywhere else focus returns to "…", as after every menu.
 */
export function getFocusAfterMenu(trigger: HTMLElement | null): HTMLElement | boolean {
  const header = trigger?.closest("[data-task-header]");

  if (!header) {
    return true;
  }

  const action = getTaskMainAction();

  if (action) {
    return action;
  }

  const body = header.parentElement?.querySelector<HTMLElement>('[data-slot="task-frame-body"]');
  // A block's screens have no frame of their own, so their body is what follows the header.
  const first = firstTaskControl(body ?? header.nextElementSibling);

  // The menu follows the body's first tab stop but can only focus HTML elements itself.
  if (first instanceof SVGElement) {
    first.focus({ preventScroll: true });
    return false;
  }

  return body ?? first ?? true;
}
