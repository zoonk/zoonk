/* oxlint-disable no-magic-numbers -- Capture heights and paddings in CSS pixels. */
/* oxlint-disable no-await-in-loop -- Each capture works one live screen at a time. */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { type Browser, type Page } from "@playwright/test";
import { z } from "zod";
import { loadCapture } from "../still-capture.mts";
import { pick } from "../store/capture-demos.mts";
import { settle } from "../store/capture-scenes.mts";

export type Lang = "en" | "pt";

const MARKET = { en: "en-US", pt: "pt-BR" } as const;

const PHONE_WIDTH = 360;

/** Device pixels for each of the app's own in a capture. */
export const PIECE_SCALE = 4;

type Piece = {
  act?: (page: Page) => Promise<void>;
  height?: number;
  pad?: number;
  /** Which of the visible matches to show, when not all of them. */
  range?: readonly [number, number];
  /** What the piece shows: everything these match, by the app's own `data-slot`. */
  show: string;
  view: string | Record<Lang, string>;
};

const slots = (...names: string[]) => names.map((name) => `[data-slot=${name}]`).join(",");
const store = (scene: string) => `store#${scene}`;

const exam = { en: store(`exam.${MARKET.en}`), pt: store(`exam.${MARKET.pt}`) };
const retry = { en: store(`retry.${MARKET.en}`), pt: store(`retry.${MARKET.pt}`) };

async function nameTwoLayers(page: Page) {
  const layers = await page.locator("[data-store-scene]").getAttribute("data-layers");

  for (const label of z.array(z.string()).parse(JSON.parse(layers ?? "[]"))) {
    await pick(page, label);
  }
}

/** Writes the query and runs it, so its result shows too. */
async function runQuery(page: Page) {
  const editor = page.locator("[data-slot=activity-code-editor] textarea");
  await editor.fill("SELECT id, price\nFROM orders\nWHERE price > 50;");
  await editor.press("Control+Enter");
  await page.locator("[data-slot=activity-canvas] table").nth(1).waitFor();
}

/** Past the call's result, to what to say differently. */
async function openReview(page: Page) {
  await page.keyboard.press("Enter");
}

const PIECES = {
  /** The call up to the learner's first question, which the review then corrects. */
  call: {
    pad: 14,
    range: [0, 2],
    show: slots("character-row", "learner-bubble"),
    view: { en: store("call.en-US"), pt: store("call") },
  },
  callReview: {
    act: openReview,
    pad: 10,
    show: "[data-slot=collapsible-content] [data-slot=result-row]",
    view: "call-feedback",
  },
  change: { pad: 16, range: [1, 3], show: slots("message"), view: "tutor-practice" },
  chart: { height: 961, show: slots("chart-visual"), view: exam },
  duel: { pad: 16, show: slots("checkpoint-question"), view: "duel" },
  essay: {
    pad: 16,
    show: "[data-slot=step-header],[data-slot=writing-result] blockquote:first-of-type,[data-slot=writing-result] blockquote:first-of-type + p",
    view: "writing-result",
  },
  goal: {
    show: slots("goal-field"),
    view: { en: store("goal.plan"), pt: store(`goal.${MARKET.pt}`) },
  },
  keys: { show: slots("piano-keyboard"), view: store("lesson") },
  labels: {
    act: nameTwoLayers,
    height: 810,
    pad: 8,
    show: "[data-slot=activity-canvas] ul",
    view: store("earth"),
  },
  missed: {
    height: 961,
    pad: 14,
    show: slots("question-title", "player-choice-scene-options"),
    view: retry,
  },
  mockClock: { show: slots("task-header"), view: store("mock") },
  mockKeys: { pad: 10, show: slots("question-actions"), view: store("mock") },
  mockQuestion: { pad: 16, show: "[data-slot=mock-question] h2", view: store("mock") },
  notebook: { pad: 16, show: slots("detail-hero"), view: "notebook" },
  options: { height: 961, pad: 8, show: slots("player-choice-scene-options"), view: exam },
  query: {
    act: runQuery,
    height: 1020,
    pad: 6,
    show: slots("activity-code-editor"),
    view: store("work.en-US"),
  },
  ready: {
    pad: 16,
    show: slots("stops-line", "first-set"),
    view: { en: store("ready.plan"), pt: store(`ready.${MARKET.pt}`) },
  },
  start: {
    pad: 14,
    show: slots("first-set"),
    view: { en: store("ready.plan"), pt: store(`ready.${MARKET.pt}`) },
  },
  today: { pad: 16, show: slots("today-path-stage", "today-set"), view: "plan-learn-anything" },
  tutor: { pad: 16, range: [0, 2], show: slots("message"), view: store("tutor") },
  verdict: { pad: 12, show: slots("verdict-bar"), view: store("lesson") },
} as const satisfies Record<string, Piece>;

export type PieceId = keyof typeof PIECES;

export async function openPhone({
  base,
  browser,
  height = 726,
  lang,
  view,
}: {
  base: string;
  browser: Browser;
  height?: number;
  lang: Lang;
  view: string;
}) {
  const page = await browser.newPage({
    colorScheme: "light",
    deviceScaleFactor: PIECE_SCALE,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    viewport: { height, width: PHONE_WIDTH },
  });

  const screenshot = await loadCapture(page, `${base}/${lang}/demo/${view}`);
  await settle(page);
  return { page, screenshot };
}

/** The box around everything a piece shows, the screen's full width when it nearly fills it. */
export async function frame(page: Page, { pad = 0, range, show }: Omit<Piece, "view">) {
  await page.locator(show).filter({ visible: true }).first().waitFor();

  return page.evaluate(
    ({ inset, only, selector }) => {
      const boxes = [...document.querySelectorAll(selector)]
        .map((node) => node.getBoundingClientRect())
        .filter((box) => box.height > 0)
        .slice(...(only ?? []));

      const left = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.left)) - inset));
      const top = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.top)) - inset));
      const right = Math.min(innerWidth, Math.max(...boxes.map((box) => box.right)) + inset);
      const bottom = Math.min(innerHeight, Math.max(...boxes.map((box) => box.bottom)) + inset);

      return { height: Math.ceil(bottom - top), width: Math.ceil(right - left), x: left, y: top };
    },
    { inset: pad, only: range, selector: show },
  );
}

async function capturePiece(
  id: string,
  piece: Piece,
  { out, ...where }: { base: string; browser: Browser; lang: Lang; out: string },
) {
  const view = typeof piece.view === "string" ? piece.view : piece.view[where.lang];
  const { page, screenshot } = await openPhone({ ...where, height: piece.height, view });

  try {
    await piece.act?.(page);

    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    });

    await page.waitForTimeout(900);
    await screenshot({ clip: await frame(page, piece), path: join(out, `${id}.png`) });
  } finally {
    await page.close();
  }
}

const PARALLEL = 4;

export async function capturePieces(where: {
  base: string;
  browser: Browser;
  lang: Lang;
  out: string;
}) {
  await mkdir(where.out, { recursive: true });
  const queue = Object.entries(PIECES).values();

  async function work() {
    for (const [id, piece] of queue) {
      await capturePiece(id, piece, where);
    }
  }

  await Promise.all(Array.from({ length: PARALLEL }, work));
}
