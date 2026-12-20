/**
 * The plates' captures (`PLATES`): each screen at its plate's width, whole or cut to the part the
 * plate shows.
 */
import { type Browser, type Page } from "@playwright/test";
import { PLATES, getPlateCrop } from "../../apps/main/src/lib/public/plate-stills.ts";
import {
  MAX_HEIGHT,
  type Size,
  type Theme,
  measureContentHeight,
  openScreen,
  save,
} from "./still-capture.mts";
import { clearBelow, clearMarks, measureLines, measureMarks } from "./still-crops.mts";

/** Room kept around a plate's part and under its `through` element, the screen's own margin. */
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
  const boxes = await page.locator(selector).evaluateAll((nodes) =>
    nodes
      .map((node) => node.getBoundingClientRect())
      .filter((rect) => rect.height > 0)
      .map((rect) => ({ bottom: rect.bottom, top: rect.top })),
  );

  if (boxes.length === 0) {
    return null;
  }

  const top = Math.min(...boxes.map((box) => box.top));
  return { height: Math.max(...boxes.map((box) => box.bottom)) - top, y: top };
}

/**
 * A plate's capture at its width: the screen's own content, cut clear of its text, or only the
 * part the plate shows.
 */
export async function captureScreen({
  base,
  browser,
  locale,
  part,
  scale,
  screen,
  size,
  theme,
  through,
}: {
  base: string;
  browser: Browser;
  locale: string;
  part?: string;
  scale?: number;
  screen: string;
  size: Size;
  theme: Theme;
  through?: string;
}) {
  const { context, page, screenshot } = await openScreen({
    base,
    browser,
    locale,
    scale,
    screen,
    size,
    theme,
  });

  const box = await page.locator("[data-slot=demo-content]").boundingBox();

  if (!box) {
    throw new Error(`${locale}/${screen} has no demo content`);
  }

  const partBox = part ? await unionBox(page, part) : null;
  const throughBox = through ? await page.locator(through).first().boundingBox() : null;
  const contentHeight = await measureContentHeight(page);
  const lines = await measureLines(page);
  const marks = await measureMarks(page);

  const natural = Math.min(
    contentHeight ?? box.height,
    box.height,
    MAX_HEIGHT - box.y,
    size.cut ?? MAX_HEIGHT,
  );

  // A screen ends with its last line and the screen's margin, not its empty room under it.
  const lastLine = Math.max(
    ...lines.filter((line) => line.bottom <= natural).map((line) => line.bottom),
  );

  const edge = Number.isFinite(lastLine) ? Math.min(natural, lastLine + PART_MARGIN) : natural;

  const throughEnd = throughBox && throughBox.y + throughBox.height + PART_MARGIN - box.y;

  const cutAt = throughEnd
    ? clearBelow({ edge: Math.min(throughEnd, size.cut ?? throughEnd), lines })
    : clearBelow({ edge, lines });

  // Where the cut ends the screen early, it ends on the last thing kept, never on a divider under it.
  const kept = Math.max(
    0,
    ...lines.filter((line) => line.bottom <= cutAt).map((line) => line.bottom),
  );

  const end = contentHeight ?? box.height;
  const height = cutAt < end - PART_MARGIN ? clearMarks({ edge: cutAt, kept, marks }) : cutAt;

  const clip = partBox
    ? {
        height: partBox.height + 2 * PART_MARGIN,
        width: box.width,
        x: box.x,
        y: partBox.y - PART_MARGIN,
      }
    : { height, width: box.width, x: box.x, y: box.y };

  const planRows = PLAN_PLATES.some(
    (plate) => plate.screen === screen && getPlateCrop(plate.laptop) === getPlateCrop(size),
  )
    ? await measurePlanRows(page, clip.y)
    : undefined;

  const image = await screenshot({ clip });
  await context.close();

  return { image, planRows };
}

export async function capturePlate(options: Parameters<typeof captureScreen>[0]) {
  const { screen, locale, theme, size } = options;
  const { image, planRows } = await captureScreen(options);
  const file = await save({ image, name: `${screen}/${locale}-${theme}-${getPlateCrop(size)}` });
  return { height: file.height, planRows, src: file.src, width: file.width };
}

/** Every size each screen's plates take, once per screen and size. */
export function plateJobs(screens: ReadonlySet<string> | null) {
  const jobs = new Map<string, { part?: string; screen: string; size: Size; through?: string }>();

  for (const plate of Object.values(PLATES)) {
    if (!screens || screens.has(plate.screen)) {
      for (const size of [plate.laptop, plate.tablet, plate.phone]) {
        const part = "part" in plate ? plate.part : undefined;
        const through = "through" in plate ? plate.through : undefined;

        jobs.set(`${plate.screen} ${getPlateCrop(size)}`, {
          part,
          screen: plate.screen,
          size,
          through: "through" in size ? size.through : through,
        });
      }
    }
  }

  return [...jobs.values()];
}
