import { canScrollAlong } from "@zoonk/ui/lib/scroll-overflow";
import { SHORTCUTS } from "@zoonk/ui/lib/shortcuts";

export const POPUP_SELECTOR =
  "[role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox']";

export const SCREEN_ENTER_ATTRIBUTE = "data-screen-enter";

/**
 * A radio isn't one: Enter on a picked answer submits it, as a radio does in a form. Nor is a
 * checkbox or button that hands Enter to the screen, such as an answer's checkbox or audio's P.
 */
const PRESSABLE_SELECTOR = [
  "a[href]",
  `button:not([role='radio'], [${SCREEN_ENTER_ATTRIBUTE}])`,
  "summary",
  "input[type='button']",
  "input[type='file']",
  "input[type='image']",
  "input[type='reset']",
  "input[type='submit']",
  "[role='button']",
  `[role='checkbox']:not([${SCREEN_ENTER_ATTRIBUTE}])`,
  "[role='link']",
  "[role^='menuitem']",
  "[role='option']",
  "[role='switch']",
  "[role='tab']",
].join(", ");

function isEditableTarget(target: EventTarget | null): boolean {
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return true;
  }

  return target instanceof HTMLElement && target.isContentEditable;
}

/**
 * Enter does nothing in a select, a read-only field or a one-line field outside a form, so there it
 * runs the screen's main action.
 */
function isEnterFree(target: EventTarget | null): boolean {
  if (target instanceof HTMLSelectElement) {
    return true;
  }

  if (target instanceof HTMLTextAreaElement) {
    return target.readOnly;
  }

  return target instanceof HTMLInputElement && (target.readOnly || target.form === null);
}

function shortcutTarget(event: KeyboardEvent): Element | null {
  return event.target instanceof Element ? event.target : document.activeElement;
}

function isKeptByField(event: KeyboardEvent): boolean {
  const target = shortcutTarget(event);

  if (!isEditableTarget(target)) {
    return false;
  }

  return !(event.key === "Enter" && isEnterFree(target));
}

/**
 * A radio or an answer's checkbox stops Enter from toggling it, yet Enter still goes on to the
 * screen, as in a form. A button that keeps focus while it waits (`focusableWhenDisabled`) stops
 * every key but Tab without handling any, so Escape still leaves the screen.
 */
function isHandledByControl(event: KeyboardEvent): boolean {
  if (!event.defaultPrevented) {
    return false;
  }

  const target = event.target instanceof Element ? event.target : null;

  if (target?.matches("button[aria-disabled='true']")) {
    return false;
  }

  const passesEnter = target?.closest(`[role='radio'], [${SCREEN_ENTER_ATTRIBUTE}]`);
  return !(event.key === "Enter" && passesEnter);
}

function scrollsToward(element: Element | null, arrow: string): boolean {
  return (
    element !== null &&
    canScrollAlong(element, arrow === "ArrowLeft" || arrow === "ArrowRight" ? "x" : "y")
  );
}

function layerOf(element: Element | null): Element | null {
  return element?.closest(POPUP_SELECTOR) ?? null;
}

/**
 * A key presses a control only in the panel it was pressed in (or on the page, outside every
 * panel), so one Enter in a sheet opened over another sheet presses only the top one's action.
 */
export function isInLayerOf(event: KeyboardEvent, control: Element): boolean {
  return layerOf(shortcutTarget(event)) === layerOf(control);
}

/** A held key acts once, so holding Enter never skips screens. */
export function isScreenShortcut(
  event: KeyboardEvent,
  { inPopup = false }: { inPopup?: boolean } = {},
): boolean {
  if (isHandledByControl(event) || event.repeat || isKeptByField(event)) {
    return false;
  }

  const element = shortcutTarget(event);

  // A focusable region, or a focused element with more to show that way, keeps arrows for native scrolling.
  if (
    event.key.startsWith("Arrow") &&
    (element?.closest("[role='region'][tabindex='0']") || scrollsToward(element, event.key))
  ) {
    return false;
  }

  const isInPopup = element !== null && element.closest(POPUP_SELECTOR) !== null;

  if (isInPopup !== inPopup) {
    return false;
  }

  return !(event.key === "Enter" && element?.closest(PRESSABLE_SELECTOR));
}

export function getNumberKeyIndex(event: KeyboardEvent): number | null {
  if (event.altKey || event.ctrlKey || event.metaKey) {
    return null;
  }

  const index = (SHORTCUTS.pick.keys as readonly string[]).indexOf(event.key);

  return index === -1 ? null : index;
}
