import { getTaskMainAction } from "@zoonk/learn/_components/task-header";
import { type MouseEvent } from "react";
import { flushSync } from "react-dom";

type Press = MouseEvent<HTMLButtonElement>;

export const LESSON_CONTENT_ID = "lesson-content";

export const LESSON_PRIMARY_ID = "lesson-primary-action";

const LESSON_BACK = "[data-lesson-back]";

/** The main action again, as the foot of Explain's sheet draws it over the bar's. */
export const LESSON_EXPLAIN_PRIMARY_ID = "lesson-explain-primary-action";

function isRendered(element: Element): boolean {
  return element.getClientRects().length > 0;
}

function isPressable(element: Element | null): element is HTMLElement {
  return element instanceof HTMLElement && !element.matches(":disabled, [aria-disabled='true']");
}

/** Screens the learner left stay mounted, hidden, so a query on the lesson must skip their copies. */
function queryShown(selector: string, root: ParentNode = document): HTMLElement | null {
  const elements = root.querySelectorAll<HTMLElement>(selector);
  return [...elements].find((element) => isRendered(element)) ?? null;
}

function getShown(id: string): HTMLElement | null {
  return queryShown(`#${id}`);
}

export function getReadyLessonPrimary(): HTMLButtonElement | null {
  const primary = getShown(LESSON_PRIMARY_ID);

  return primary instanceof HTMLButtonElement && isPressable(primary) ? primary : null;
}

export function getLessonFocusTarget(): HTMLElement | null {
  return getTaskMainAction() ?? document.querySelector(`#${LESSON_CONTENT_ID}`);
}

export function focusLessonAfterTurn(): void {
  requestAnimationFrame(() => getLessonFocusTarget()?.focus({ preventScroll: true }));
}

/** A screen reader's click in Chromium keeps its button pressed, which a tap or click has already released: https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/core/events/simulated_event_util.cc */
function isVirtualPress({ nativeEvent }: Press): boolean {
  if (nativeEvent instanceof PointerEvent) {
    return nativeEvent.pointerType === "" || nativeEvent.buttons === 1;
  }

  return nativeEvent.detail === 0;
}

function updateThenFocus(update: () => void, getTarget: () => HTMLElement | null | undefined) {
  flushSync(update);
  getTarget()?.focus({ preventScroll: true });
}

/**
 * A tap or click leaves focus where the browser puts it, so Enter afterwards still runs the screen's
 * main action. A control its press hid lets go at once: the browser waits for its next frame, and a
 * key pressed before then would press the hidden control again.
 */
export function updateKeepingFocus(
  event: Press,
  update: () => void,
  getTarget: () => HTMLElement | null | undefined,
) {
  if (isVirtualPress(event)) {
    updateThenFocus(update, getTarget);
    return;
  }

  const control = event.currentTarget;
  flushSync(update);

  if (!isRendered(control)) {
    control.blur();
  }
}

/** Each screen has its own action bar, so a turn takes away the control that had focus. */
function getFocusAfterTurn(fromBack: boolean): HTMLElement | null {
  const focused = document.activeElement;

  if (focused && focused !== document.body && isRendered(focused)) {
    return null;
  }

  const back = fromBack ? queryShown(LESSON_BACK) : null;
  const primary = getShown(LESSON_PRIMARY_ID);
  const focusable = primary && !primary.matches(":disabled") ? primary : null;

  return (
    (isPressable(back) ? back : null) ??
    focusable ??
    document.querySelector(`#${LESSON_CONTENT_ID}`)
  );
}

export function pressKeepingFocus(event: Press, press: () => void): void {
  const fromBack = event.currentTarget.matches(LESSON_BACK);
  updateKeepingFocus(event, press, () => getFocusAfterTurn(fromBack));
}

export function turnKeepingFocus(turn: () => void): void {
  const active = document.activeElement;
  const fromBack = active?.matches(LESSON_BACK) ?? false;

  if (fromBack || active?.id === LESSON_PRIMARY_ID) {
    updateThenFocus(turn, () => getFocusAfterTurn(fromBack));
    return;
  }

  turn();
}
