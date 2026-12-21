import { expect } from "vitest";
import { type Locator, page } from "vitest/browser";
import { focusOn, press } from "./activity-player";

const MAX_TABS = 40;

/** A locator, or the element itself where nothing but its text could name it (a formula's scroller). */
type TabTarget = HTMLElement | Locator;

function find(target: TabTarget): Element | null {
  return target instanceof HTMLElement ? target : target.query();
}

function isFocused(target: TabTarget) {
  const element = find(target);
  return element !== null && element === document.activeElement;
}

function showsFocus(element: Element | null) {
  if (!element) {
    return false;
  }

  const style = getComputedStyle(element);
  const outline = style.outlineStyle !== "none" && style.outlineWidth !== "0px";

  return (
    outline ||
    style.boxShadow !== "none" ||
    getComputedStyle(element, "::before").boxShadow !== "none"
  );
}

/** A scroller that fades its edges draws its ring on its parent, which the fade's mask doesn't clip. */
function expectVisibleFocus(target: TabTarget) {
  const element = find(target);

  if (!element) {
    throw new Error("The focused target left the page");
  }

  expect(
    showsFocus(element) || showsFocus(element.parentElement),
    "the focused control shows where focus is",
  ).toBe(true);
}

export async function tabTo(target: TabTarget) {
  await expect.element(target).toBeVisible();

  if (isFocused(target)) {
    return;
  }

  for (let stop = 0; stop < MAX_TABS; stop += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Each Tab moves focus one stop.
    await press("Tab");

    if (isFocused(target)) {
      expectVisibleFocus(target);
      return;
    }
  }

  const name =
    target instanceof HTMLElement ? `the <${target.localName}> it was given` : target.selector;

  throw new Error(`Tab never reached ${name}`);
}

/**
 * Moves an item of a sortable list between positions (from 1) with Space and the arrows. dnd-kit
 * announces a lift before it listens for arrows, which it starts in a zero-delay timer, so this
 * waits for a timer queued after that one: an arrow pressed sooner is lost.
 */
export async function moveWithKeyboard({
  from,
  item,
  to,
}: {
  from: number;
  item: string;
  to: number;
}) {
  const status = page.getByRole("status").filter({ hasText: item });
  const direction = Math.sign(to - from);

  const handle = page.getByRole("button", { exact: true, name: item });

  // The rows draw before their drag code arrives; a press before then moves nothing.
  await expect.element(handle).toHaveAttribute("aria-roledescription", "sortable");

  await focusOn(handle);
  await press("Space");

  await expect.element(status).toMatchTextContent(`${item} is over position ${from}.`);

  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

  for (let position = from + direction; position !== to + direction; position += direction) {
    // oxlint-disable-next-line no-await-in-loop -- Each arrow moves the item one place.
    await press(direction < 0 ? "ArrowUp" : "ArrowDown");

    // oxlint-disable-next-line no-await-in-loop -- The next arrow moves from where this one left it.
    await expect.element(status).toMatchTextContent(`${item} is over position ${position}.`);
  }

  await press("Space");

  await expect.element(status).toMatchTextContent(`${item} dropped at position ${to}.`);
}
