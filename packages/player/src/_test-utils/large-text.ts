import { onTestFinished } from "vitest";
import { page } from "vitest/browser";

const SMALL_PHONE = { height: 700, width: 320 };

/** A 320 px phone with its text at `scale` (200% by default), back to the harness's after the test. */
export async function atLargeTextOnSmallPhone(scale = "200%") {
  const fontSize = document.documentElement.style.fontSize;

  await page.viewport(SMALL_PHONE.width, SMALL_PHONE.height);
  document.documentElement.style.fontSize = scale;

  onTestFinished(() => {
    document.documentElement.style.fontSize = fontSize;
  });
}

function visibleText(button: HTMLElement) {
  const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;

    const hidden =
      !parent ||
      parent.getClientRects().length === 0 ||
      parent.closest(".sr-only, [data-slot='shortcut-kbd']");

    if (node instanceof Text && node.data.trim() && !hidden) {
      texts.push(node);
    }
  }

  return texts;
}

/** Each button or link in the bottom bar that runs off the screen or past its own box. */
export function cutOffLabels() {
  const bar = document.querySelector("[data-slot='bottom-bar']");

  if (!bar) {
    return ["the lesson has no bottom bar"];
  }

  const buttons = [...bar.querySelectorAll<HTMLElement>("a, button")];
  const cutOff: string[] = [];

  for (const button of buttons.filter((item) => item.getClientRects().length > 0)) {
    const box = button.getBoundingClientRect();
    const name = button.getAttribute("aria-label") ?? button.textContent;

    if (box.left < 0 || box.right > window.innerWidth) {
      cutOff.push(`${name} is off screen`);
    }

    for (const text of visibleText(button)) {
      const range = document.createRange();
      range.selectNodeContents(text);
      const label = range.getBoundingClientRect();

      if (label.left < box.left || label.right > box.right) {
        cutOff.push(`${name} cuts off "${text.data}"`);
      }
    }
  }

  return cutOff;
}
