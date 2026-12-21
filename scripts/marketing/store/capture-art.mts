/* oxlint-disable no-magic-numbers -- Store canvas dimensions, crop coordinates and gesture timings. */
/* oxlint-disable no-await-in-loop -- Each page runs one capture or interaction at a time. */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { type Theme, loadCapture } from "../still-capture.mts";
import { settle } from "./capture-scenes.mts";

/** Each crop from its drawing's top left corner, so text the player adds or drops above it moves nothing. */
const pieces = [
  ["moleculeBuilder", 26, 66, 274, 112],
  ["geometryBoard", 6, 6, 314, 266],
  ["balance", 0, 0, 326, 177],
  ["unitCircle", 2, 0, 322, 298],
  ["notationPlayer", 1, 1, 324, 162],
  ["numberLine", 2, 0, 322, 155],
  ["formulaModel-simulation", 1, 0, 324, 121],
] as const;

/** The first drawing on the tool's canvas, past the icons on its buttons. */
async function drawingOrigin(page: Page) {
  const boxes = await page.locator("[data-slot=activity-canvas] svg").evaluateAll((nodes) =>
    nodes.map((node) => {
      const { width, x, y } = node.getBoundingClientRect();
      return { width, x, y };
    }),
  );

  const drawing = boxes.find(({ width }) => width > 200);

  if (!drawing) {
    throw new Error("No drawing on the canvas");
  }

  return { x: Math.round(drawing.x), y: Math.round(drawing.y) };
}

export async function captureArt({
  base,
  browser,
  out,
  theme = "light",
}: {
  base: string;
  browser: Browser;
  out: string;
  theme?: Theme;
}) {
  await mkdir(out, { recursive: true });

  const page = await browser.newPage({
    colorScheme: theme,
    deviceScaleFactor: 5,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    viewport: { height: 1050, width: 390 },
  });

  const url = `${base}/en/demo/store`;

  try {
    await loadCapture(page, `${url}#art`);
    await savePoses(page, out);

    for (const [name, left, top, width, height] of pieces) {
      const shot = await loadCapture(page, `${url}?piece=${name}#tool.${name}`);
      await page.locator("[data-slot=activity-canvas] svg").first().waitFor({ state: "attached" });
      await settle(page);
      const origin = await drawingOrigin(page);
      const clip = { height, width, x: origin.x + left, y: origin.y + top };
      await shot({ clip, path: join(out, `${name}.png`) });
    }
  } finally {
    await page.close();
  }
}
async function dragVertex(page: Page, url: string, out: string, wide: boolean) {
  const triangle = await loadCapture(page, `${url}board#move.geometryBoard`);
  const point = page.getByRole("slider").last();
  await point.waitFor();
  await settle(page);
  const target = await point.boundingBox();

  if (!target) {
    throw new Error("No movable vertex");
  }

  const x = target.x + target.width / 2;
  const y = target.y + target.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 84, y + 24, { steps: 15 });

  await triangle({
    clip: wide
      ? { height: 340, width: 576, x: 72, y: 144 }
      : { height: 276, width: 322, x: 34, y: 144 },
    path: join(out, wide ? "wideTriangle.png" : "triangle.png"),
  });

  await page.mouse.up();
}
export async function captureMotion({
  wide = false,
  base,
  browser,
  out,
  theme = "light",
}: {
  base: string;
  browser: Browser;
  out: string;
  theme?: Theme;
  wide?: boolean;
}) {
  const page = await browser.newPage({
    colorScheme: theme,
    deviceScaleFactor: 5,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    viewport: { height: 844, width: wide ? 720 : 390 },
  });

  const url = `${base}/en/demo/store?drag=`;

  try {
    await dragVertex(page, url, out, wide);
    const curve = await loadCapture(page, `${url}plot#move.formulaModel-simulation`);
    const angle = page.getByRole("slider").first();
    await angle.waitFor();
    await settle(page);
    await angle.focus();

    for (let i = 0; i < 15; i += 1) {
      await page.keyboard.press("ArrowRight");
    }

    await angle.blur();
    const plot = await page.locator("[data-slot=activity-plot]").boundingBox();
    const slider = await page.locator("[data-slot=slider]").first().boundingBox();

    if (!plot || !slider) {
      throw new Error("No trajectory");
    }

    const graph = await curve({ clip: plot });

    const control = await curve({
      clip: { ...slider, height: slider.height - 25, y: slider.y + 25 },
    });

    await sharp(graph)
      .extend({ background: "#f8f8f8", bottom: 220 })
      .composite([{ gravity: "south", input: control }])
      .png()
      .toFile(join(out, wide ? "wideCurve.png" : "curve.png"));
  } finally {
    await page.close();
  }
}

export async function savePoses(page: Page, out: string) {
  await page.locator("[data-art] svg").first().waitFor();

  const poses = await page.locator("[data-art]").evaluateAll((nodes) =>
    nodes.map((node) => {
      const svg = node.querySelector("svg");

      if (!svg) {
        throw new Error("Missing buddy");
      }

      svg.removeAttribute("class");
      svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const style = getComputedStyle(document.documentElement);

      return {
        id: node.dataset.art,
        svg: svg.outerHTML.replaceAll(/var\((?<token>--belt-[\w-]+)\)/gu, (_, token: string) =>
          style.getPropertyValue(token).trim(),
        ),
      };
    }),
  );

  for (const pose of poses) {
    await writeFile(join(out, `${pose.id}.svg`), pose.svg);
  }
}
