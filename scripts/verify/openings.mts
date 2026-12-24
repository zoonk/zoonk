import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { type Page } from "@playwright/test";
import { OVERLAY } from "./panels.mts";
import { screenshot } from "./screenshot.mts";
import { type Action, isMenuRow } from "./states-probe.mts";
import { type ViewportName } from "./viewports.mts";

/** A sheet, dialog or menu a press opened: the presses that led to it, and its pictures. */
export type Opened = { files: string[]; how: string };

export type Pressing = { folder: string; seen: Set<string>; size: ViewportName };

/** What an earlier press of the walk failed to save, which would cover the sheet. */
const HIDE_TOASTS =
  "[data-slot=toast-viewport], [data-slot=toast-viewport] * { visibility: hidden !important }";

const PICTURE_DIGITS = 2;

/** Less hidden than this is padding, not something to read. */
const SCROLLED_PX = 8;

/** What opened last says, and how far it scrolls; `toEnd` scrolls it there, or back to its start. */
function readOpened({ selector, toEnd }: { selector: string; toEnd: boolean }) {
  const box = [...document.querySelectorAll<HTMLElement>(selector)]
    .toReversed()
    .find((element) => element.checkVisibility());

  if (!box) {
    return null;
  }

  const scroller = [box, ...box.querySelectorAll<HTMLElement>("*")].find(
    (element) =>
      /auto|scroll/u.test(getComputedStyle(element).overflowY) &&
      element.scrollHeight > element.clientHeight,
  );

  if (scroller) {
    scroller.scrollTop = toEnd ? scroller.scrollHeight : 0;
  }

  return {
    more: scroller ? scroller.scrollHeight - scroller.clientHeight : 0,
    words: globalThis.zoonkPage.label(box, true),
  };
}

export async function readScreen(page: Page) {
  return page.evaluate(() => globalThis.zoonkPage.label(document.body, true));
}

/**
 * Pictures each thing a press opens once per run and size, by its words with numbers left out, since
 * most of a form's faults are seen, not measured: a sheet's title that says nothing, a field showing
 * the wrong words, a cut label. One that scrolls is pictured at its end too.
 */
export function openingAlbum(page: Page, { folder, seen, size }: Pressing) {
  const opened: Opened[] = [];
  const selector = OVERLAY.replaceAll(":visible", "");

  return {
    opened,
    async picture(how: string) {
      const found = await page.evaluate(readOpened, { selector, toEnd: false });

      const words = createHash("sha256")
        .update(`${size} ${found?.words.replaceAll(/\d+/gu, "0")}`)
        .digest("hex");

      if (!found || seen.has(words)) {
        return;
      }

      seen.add(words);
      await mkdir(folder, { recursive: true });
      const number = String(opened.length + 1).padStart(PICTURE_DIGITS, "0");
      const start = join(folder, `${number}.png`);
      await screenshot(page, { path: start, scale: "css", style: HIDE_TOASTS });
      const files = [start];

      if (found.more > SCROLLED_PX) {
        const end = join(folder, `${number}-end.png`);
        await page.evaluate(readOpened, { selector, toEnd: true });
        await screenshot(page, { path: end, scale: "css", style: HIDE_TOASTS });
        await page.evaluate(readOpened, { selector, toEnd: false });
        files.push(end);
      }

      opened.push({ files, how });
    },
  };
}

/** The rows of a menu this run hasn't walked yet at this size: the account's is on every page. */
export function unwalkedRows({ seen, size }: Pressing, menu: Action, inside: Action[]) {
  const rows = inside.filter((each) => isMenuRow(each));
  const key = [size, menu.id, ...rows.map((row) => row.id)].join(" ");

  if (seen.has(key)) {
    return [];
  }

  seen.add(key);
  return rows;
}
