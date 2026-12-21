/**
 * The plates' captures (`PLATES`): each screen at its plate's width, whole or cut to the part the
 * plate shows.
 */
import { type Browser, type Page } from "@playwright/test";
import {
  PLATES,
  getPlateCrop,
  getPlateSizes,
} from "../../apps/main/src/lib/public/plate-stills.ts";
import {
  MAX_HEIGHT,
  type Size,
  type Theme,
  measureContentHeight,
  openScreen,
  save,
} from "./still-capture.mts";
import { clearBelow, clearMarks, measureLines, measureMarks } from "./still-crops.mts";

/**
 * Room kept around a plate's part and under the last thing its `through` element draws, the
 * screen's own margin.
 */
const PART_MARGIN = 16;

const PLAN_PLATES = [PLATES.planExam, PLATES.planLanguage, PLATES.planCareer];

async function measurePlanRows(page: Page, top: number) {
  return page.locator("[data-slot=stop-rows]").evaluate((list, origin) => {
    const lesson = list.querySelector("[aria-current=step]");
    const review = lesson?.nextElementSibling;
    const following = list.querySelector("[data-slot=following-set]");
    const practice = following?.previousElementSibling;

    if (!lesson || !review || !practice || !following) {
      throw new Error("The study plan example is missing a row for a margin note");
    }

    function center(row: Element) {
      const box = row.getBoundingClientRect();
      return box.top + box.height / 2 - origin;
    }

    return {
      following: center(following),
      lesson: center(lesson),
      practice: center(practice),
      review: center(review),
    };
  }, top);
}

/** The box around every element `selector` names, such as a result's picture, title and numbers. */
async function unionBox(page: Page, selector: string) {
  const boxes = await page.locator(selector).evaluateAll((nodes) => {
    const rects: DOMRect[] = [];

    function measure(node: Element) {
      if (getComputedStyle(node).display === "contents") {
        for (const child of node.children) {
          measure(child);
        }
      } else {
        rects.push(node.getBoundingClientRect());
      }
    }

    for (const node of nodes) {
      measure(node);
    }

    return rects
      .filter((rect) => rect.height > 0)
      .map((rect) => ({ bottom: rect.bottom, top: rect.top }));
  });

  if (boxes.length === 0) {
    return null;
  }

  const top = Math.min(...boxes.map((box) => box.top));
  return { height: Math.max(...boxes.map((box) => box.bottom)) - top, y: top };
}

/** Fit the lesson to its content. A shorter viewport can hide a verdict's reason. */
async function raisePinned(page: Page, pinned: string) {
  const piece = page.locator(pinned).first();
  await piece.waitFor({ state: "visible" });

  await piece.evaluate((element) => {
    const player = element.closest<HTMLElement>("[data-slot=lesson-player]");

    if (!player) {
      throw new Error("Expected the pinned piece in the lesson player");
    }

    player.style.height = "max-content";
  });
}

/**
 * A plate's capture at its width: the screen's own content, cut clear of its text, or only the
 * part the plate shows.
 */
export async function capturePlate({
  base,
  browser,
  locale,
  part,
  pinned,
  screen,
  size,
  theme,
  through,
}: {
  base: string;
  browser: Browser;
  locale: string;
  part?: string;
  pinned?: string;
  screen: string;
  size: Size;
  theme: Theme;
  through?: string;
}) {
  const { context, page, screenshot } = await openScreen({
    base,
    browser,
    locale,
    screen,
    size,
    theme,
  });

  if (pinned) {
    await raisePinned(page, pinned);
  }

  const box = await page.locator("[data-slot=demo-content]").boundingBox();

  if (!box) {
    throw new Error(`${locale}/${screen} has no demo content`);
  }

  const partBox = part ? await unionBox(page, part) : null;
  const contentHeight = await measureContentHeight(page);
  const lines = await measureLines(page);
  const { drawnEnd, marks } = await measureMarks(page, through);

  const natural = Math.min(
    contentHeight ?? box.height,
    box.height,
    MAX_HEIGHT - box.y,
    size.cut ?? MAX_HEIGHT,
  );

  function lastLineBefore(limit: number) {
    return Math.max(...lines.filter((line) => line.bottom <= limit).map((line) => line.bottom));
  }

  const lastLine = lastLineBefore(natural);
  const edge = Number.isFinite(lastLine) ? Math.min(natural, lastLine + PART_MARGIN) : natural;

  const throughEnd = drawnEnd && drawnEnd + PART_MARGIN;

  const cutAt = throughEnd
    ? clearBelow({ edge: Math.min(throughEnd, size.cut ?? throughEnd), lines })
    : clearBelow({ edge, lines });

  // Where the cut ends the screen early, it ends on the last thing kept, never on a divider under it.
  const kept = Math.max(0, lastLineBefore(cutAt));

  const end = contentHeight ?? box.height;
  const height = cutAt < end - PART_MARGIN ? clearMarks({ edge: cutAt, kept, marks }) : cutAt;

  const y = partBox
    ? Math.max(partBox.y - PART_MARGIN, Math.ceil(box.y + lastLineBefore(partBox.y - box.y)))
    : box.y;

  const clip = {
    height: partBox ? partBox.y + partBox.height + PART_MARGIN - y : height,
    width: box.width,
    x: box.x,
    y,
  };

  const planRows = PLAN_PLATES.some(
    (plate) => plate.screen === screen && getPlateCrop(plate.laptop) === getPlateCrop(size),
  )
    ? await measurePlanRows(page, clip.y)
    : undefined;

  const image = await screenshot({ clip });
  await context.close();

  const file = await save({ image, name: `${screen}/${locale}-${theme}-${getPlateCrop(size)}` });
  return { height: file.height, planRows, src: file.src, width: file.width };
}

/**
 * Every size each screen's plates take, once per screen and size. Two plates that share a capture
 * show the same part of the screen, or the later one would replace the other's picture.
 */
export function plateJobs(screens: ReadonlySet<string> | null) {
  const jobs = new Map<
    string,
    { part?: string; pinned?: string; screen: string; size: Size; through?: string }
  >();

  for (const plate of Object.values(PLATES)) {
    if (!screens || screens.has(plate.screen)) {
      for (const size of Object.values(getPlateSizes(plate))) {
        const part = "part" in plate ? plate.part : undefined;
        const through = "through" in plate ? plate.through : undefined;

        const job = {
          part,
          pinned: "pinned" in plate ? plate.pinned : undefined,
          screen: plate.screen,
          size,
          through: "through" in size ? size.through : through,
        };

        const name = `${plate.screen} ${getPlateCrop(size)}`;
        const shared = jobs.get(name);

        if (
          shared &&
          (shared.part !== job.part ||
            shared.pinned !== job.pinned ||
            shared.through !== job.through)
        ) {
          throw new Error(
            `Two plates take ${name} and show different parts of the screen. Name one apart with its size's \`as\`.`,
          );
        }

        jobs.set(name, job);
      }
    }
  }

  return [...jobs.values()];
}
