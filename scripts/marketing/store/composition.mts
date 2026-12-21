/* oxlint-disable no-magic-numbers -- Art direction in CSS pixels, including rotation and crop rectangles. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Page } from "@playwright/test";
import { type StoreFrame, type StoreMarket } from "../studio/src/store/store-frames.ts";
import { MARKET_SAMPLES } from "../studio/src/store/store-markets.ts";
import { deviceLayout } from "./device-layout.mts";
import { portrait } from "./portrait.mts";
import { readCaptions } from "./words.mts";

const base = join(import.meta.dirname, "../../../packages/player/src/_test-utils/fonts");
const style = readFileSync(join(import.meta.dirname, "store.css"), "utf8");

const fonts = ["geist-latin-ext", "geist-latin"]
  .map(
    (file) =>
      `@font-face{font-family:Geist;src:url(data:font/woff2;base64,${readFileSync(
        join(base, `${file}.woff2`),
      ).toString("base64")});font-weight:100 900}`,
  )
  .join("");

export const storeStyle = fonts + style;

const world = join(import.meta.dirname, "../studio/public/marketing/store/earth.svg");

const aqua = "#acfff0",
  ink = "#0e1632";

/** The brand's backgrounds, each with its headline colors, shared by the store and social pictures. */
export const GROUNDS = {
  blue: {
    accent: aqua,
    bg: "linear-gradient(145deg,#133bf1,#2156ff 50%,#4b8afa)",
    color: "white",
    dark: true,
  },
  light: {
    accent: "#144af2",
    bg: "linear-gradient(148deg,#f6f9ff,#dceaff 47%,#bcd2ff)",
    color: ink,
    dark: false,
  },
  mint: {
    accent: "#00695f",
    bg: "linear-gradient(147deg,#e5fff8,#a3eee4 70%,#8de2db)",
    color: ink,
    dark: false,
  },
  peach: {
    accent: "#a43800",
    bg: "linear-gradient(150deg,#fff6df,#ffc57d)",
    color: ink,
    dark: false,
  },
  purple: {
    accent: aqua,
    bg: "linear-gradient(148deg,#4221ad,#6b49eb 55%,#a388fe)",
    color: "white",
    dark: true,
  },
} as const;

export type Ground = keyof typeof GROUNDS;

export const grid = '<div class="grid"></div>';
type Scene = StoreFrame | "header" | "feature";
export type Canvas = { id: string; width: number; height: number };
export type Request = {
  featureTitle?: StoreFrame;
  canvas: Canvas;
  market: StoreMarket;
  scene: Scene;
  source: string;
};

export const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function at(x: number, y: number, spanWidth: number, rotation = 0) {
  return `left:${x}px;top:${y}px;width:${spanWidth}px;transform:rotate(${rotation}deg);`;
}

export function data(file: string) {
  return `data:${file.endsWith("svg") ? "image/svg+xml" : "image/png"};base64,${readFileSync(
    file,
  ).toString("base64")}`;
}

function artFile(root: string, id: string) {
  return id === "world" ? world : join(root, "art", `${id}.png`);
}

const tools = new Set([
  "world",
  "geometryBoard",
  "moleculeBuilder",
  "unitCircle",
  "numberLine",
  "balance",
  "notationPlayer",
  "formulaModel-simulation",
  "keys",
  "triangle",
  "curve",
  "wideCurve",
  "wideTriangle",
]);

type Artwork = Scene | "balance" | "check" | "chem";

function background(scene: Artwork): Ground {
  if (["check", "lesson", "languagePlan", "feedback", "retry", "result"].includes(scene)) {
    return "light";
  }

  if (["tutor", "speaking", "review"].includes(scene)) {
    return "mint";
  }

  if (scene === "earth") {
    return "peach";
  }

  return ["balance", "chem", "duel", "work", "reply", "motion"].includes(scene) ? "purple" : "blue";
}

export function palette(scene: Artwork) {
  return GROUNDS[background(scene)];
}

export function headline(
  { accent, color }: (typeof GROUNDS)[Ground],
  rows: readonly [string, string | null],
  position: string,
) {
  return `<h1 style="${position}color:${color}"><span>${escape(rows[0])}</span><span style="color:${accent}">${escape(rows[1] ?? "")}</span></h1>`;
}

function elements({ market, scene, source, featureTitle }: Request) {
  const locale = market.split("-")[0] ?? "en";
  const src = join(source, locale);

  const captions = readCaptions(src, market);
  const sample = MARKET_SAMPLES[market];
  const key = scene === "feature" ? (featureTitle ?? "search") : scene;
  const rows = key === "exam" || key === "examPlan" || key === "work" ? sample[key] : captions[key];

  const plus = (["mock", "result", "review"] as Scene[]).includes(key) ? captions.plus?.[0] : null;

  const { bg, color, dark } = palette(scene);

  function caption(x: number, y: number, width: number, size: number, discloseOnly = false) {
    if (!rows?.[1]) {
      return "";
    }

    const title = discloseOnly
      ? ""
      : headline(palette(scene), rows, `${at(x, y, width)}font-size:${size}px;`);

    return title + (plus ? `<p style="${at(x, y, width)}color:${color}">${escape(plus)}</p>` : "");
  }

  function buddy(pose: string, x: number, y: number, spanWidth: number, rotation = 0) {
    return `<img class="art" style="${at(x, y, spanWidth, rotation)}" src="${data(
      join(source, "art", `${pose}.svg`),
    )}">`;
  }

  function piece(
    name: string,
    x: number,
    y: number,
    spanWidth: number,
    rotation = 0,
    radius = 22,
    cut?: readonly [number, number],
  ) {
    const cutName = market === "en-US" && ["intro", "call"].includes(name) ? `${name}.en-US` : name;
    const file = tools.has(name) ? artFile(source, name) : join(src, `${cutName}.png`);
    const crop = cut ? `height:${(cut[1] * spanWidth) / 360}px;` : "";
    const offset = cut ? (-cut[0] * spanWidth) / 360 : 0;

    return `<div class="tile" style="${at(x, y, spanWidth, rotation)}border-radius:${radius}px;${
      crop
    }"><img style="top:${offset}px" src="${data(file)}"></div>`;
  }

  function screen(variant: string, name: string, cut?: readonly [number, number]) {
    const target = market === "en-US" && ["intro", "call"].includes(name) ? `${name}.en-US` : name;
    const file = `${variant}.${target}`;
    const png = readFileSync(join(src, `${file}.png`));
    const ratio = cut ? cut[1] / 360 : png.readUInt32BE(20) / png.readUInt32BE(16);

    return {
      draw: (x: number, y: number, span: number) => piece(file, x, y, span, 0, 18, cut),
      ratio,
    };
  }

  return { bg, buddy, caption, locale, piece, plus, screen, under: dark ? grid : "" };
}

export type Parts = ReturnType<typeof elements>;

function banner({ scene }: Request, { piece, buddy, caption, under }: Parts) {
  if (scene === "header") {
    return (
      under +
      piece("geometryBoard", -36, 120, 296, -12, 24) +
      piece("balance", 1016, 174, 318, 10, 22) +
      piece("numberLine", 222, -42, 282, 9, 22) +
      piece("unitCircle", 824, -70, 231, -12, 22) +
      piece("formulaModel-simulation", 744, 407, 342, -6, 24) +
      piece("notationPlayer", 150, 432, 371, 9, 24) +
      piece("world", 373, 204, 193, -8, 16) +
      piece("moleculeBuilder", 714, 184, 181, 7, 13) +
      piece("keys", 723, 281, 171, -5, 13) +
      buddy("cheer", 529, 128, 222, -6)
    );
  }

  if (scene === "feature") {
    return (
      under +
      piece("geometryBoard", -56, 316, 225, -13) +
      piece("moleculeBuilder", 664, 41, 267, 9) +
      piece("world", 778, 244, 230, -5) +
      buddy("cheer", 584, 175, 217, -6) +
      caption(65, 150, 352, 69)
    );
  }

  return (
    under +
    piece("geometryBoard", -34, 61, 275, -13, 28) +
    piece("unitCircle", 1054, 358, 306, -9, 28) +
    piece("balance", 799, 0, 346, 10, 29) +
    piece("moleculeBuilder", 412, 30, 321, -9, 22) +
    buddy("happy", 146, 531, 326, 8) +
    piece("numberLine", 703, 653, 378, -8, 27) +
    caption(294, 286, 342, 64) +
    piece("goal.earth", 294, 451, 345, 0, 16) +
    piece("world", 676, 270, 264, -4, 18) +
    piece("layers", 674, 430, 287, 1, 16)
  );
}

function layout(scene: Scene, canvas: Canvas) {
  if (["feature", "search", "header"].includes(scene)) {
    return { compose: banner, width: scene === "feature" ? 1024 : 1280 };
  }

  return ["phone", "iphone"].includes(canvas.id)
    ? { compose: portrait, width: 402 }
    : { compose: deviceLayout, width: 720 };
}
/** Waits for the fonts and pictures, then shrinks a headline too long for its room. */
export function settleTitle(page: Page) {
  return page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode()));

    for (const title of document.querySelectorAll("h1")) {
      const maximum = title.clientWidth;
      let size = Number(getComputedStyle(title).fontSize.replace("px", ""));

      while (title.scrollWidth > maximum && size > 20) {
        size -= 0.5;
        title.style.fontSize = `${size}px`;
      }

      if (title.scrollWidth > maximum) {
        throw new Error("Title does not fit");
      }
    }

    const title = document.querySelector("h1");
    const disclosure = document.querySelector("p");

    if (title && disclosure) {
      disclosure.style.top = `${title.offsetTop + title.clientHeight + 6}px`;
    }
  });
}

export async function render(page: Page, req: Request) {
  const { canvas, scene } = req;
  const { width, height } = canvas;
  const parts = elements(req);
  const { width: designWidth, compose } = layout(scene, canvas);
  const scale = width / designWidth;
  const designHeight = height / scale;
  const content = compose(req, parts, designHeight);
  await page.setViewportSize({ height, width });

  await page.setContent(
    `<!doctype html><html lang="${parts.locale}"><head><meta charset="utf-8"><style>${storeStyle}</style></head><body><main style="transform:scale(${scale});width:${designWidth}px;height:${designHeight}px;background:${parts.bg}">${content}</main></body></html>`,
  );

  await settleTitle(page);
  return page.screenshot({ type: "png" });
}
