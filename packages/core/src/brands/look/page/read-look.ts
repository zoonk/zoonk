import { cssNumber } from "../../../library/drawings/page/scripts/css";
import { type Painted, contrastOf, createPainter, tintOf } from "./colors";
import { type Votes, rank, shareOf, vote } from "./votes";
import { DEEPEST, OVERLAYS, SOLID, type Words, isShown, pageUnder, readWords } from "./words";

/**
 * What a company's website looks like, read off its home page as a browser drew it. These scripts run
 * in that page (`read-website-look.ts`), so what they answer is a claim.
 */
type SeenFace = { family: string; tracking: number; weight: number };

type SeenColors = { button: string | null; page: string; text: string | null };

export type SeenLook = {
  body: SeenFace | null;
  colors: SeenColors;
  /** The main button's corner, as a share of its height. */
  corner: number | null;
  /** Letters on the page, by which a wall is told from a page. */
  letters: number;
  title: SeenFace | null;
  titles: number;
};

type Paint = (value: string) => Painted;

const READABLE = 4.5;

const PICTURES = "img,video,picture,canvas,svg,iframe";
const GRID = { across: 90, down: 45, inset: 20 };

/** A long paragraph says no more about the page's color than this much of it. */
const MOST_LETTERS = 160;
const PAGE_WEIGHTS = { painted: 0.35, root: 0.1, underWords: 0.55 };
/** Redder, greener or bluer than this and it's a color, not a warm or a cool gray. */
const TINTED = 60;
const MOSTLY = 0.5;

const TEXT = { largest: 21, shortest: 12, smallest: 13 };
const TITLE = { shortest: 5, smallest: 26 };
const HEADING_SIZE = 20;
const FIRST_SCREEN = 3;
const GRAYEST_INK = 90;
const RARE_INK = 0.07;

const BUTTON = { height: { max: 80, min: 26 }, letters: 40, width: { max: 440, min: 56 } };
const STANDS_OUT = 1.25;
const STRONG = 2;
const COMMON_FILL = 0.35;
const PERCENT = 100;
const HALF = 0.5;

/** What most of the page is painted, over a grid of its first screens. */
function readPainted(paint: Paint): Votes {
  const painted: Votes = new Map();
  const end = Math.min(document.documentElement.scrollHeight, DEEPEST);

  for (let top = 0; top < end; top += innerHeight) {
    scrollTo({ behavior: "instant", top });

    for (let down = GRID.inset; down < innerHeight; down += GRID.down) {
      for (let across = GRID.inset; across < innerWidth; across += GRID.across) {
        const at = document.elementFromPoint(across, down);
        const page = at && !at.closest(`${OVERLAYS},${PICTURES}`) ? pageUnder(at, paint) : null;

        if (page) {
          vote(painted, page, 1);
        }
      }
    }
  }

  scrollTo({ behavior: "instant", top: 0 });
  return painted;
}

function readRoot(paint: Paint): string {
  const own = [document.body, document.documentElement]
    .map((element) => paint(getComputedStyle(element).backgroundColor))
    .find(({ alpha }) => alpha > SOLID);

  return own?.hex ?? "#ffffff";
}

/** What its paragraphs sit on and most of it is painted. A colored one is a season or a section, unless it's half the page. */
function readPage(words: readonly Words[], paint: Paint): string {
  const underWords: Votes = new Map();

  for (const { inFrame, length, page } of words) {
    if (page && !inFrame) {
      vote(underWords, page, Math.min(length, MOST_LETTERS));
    }
  }

  const painted = readPainted(paint);
  const root = readRoot(paint);
  const pages: Votes = new Map();

  for (const page of new Set([...underWords.keys(), ...painted.keys()])) {
    vote(pages, page, shareOf(underWords, page) * PAGE_WEIGHTS.underWords);
    vote(pages, page, shareOf(painted, page) * PAGE_WEIGHTS.painted);
    vote(pages, page, page === root ? PAGE_WEIGHTS.root : 0);
  }

  return (
    rank(pages).find(({ answer, weight }) => tintOf(answer) <= TINTED || weight >= MOSTLY)
      ?.answer ?? root
  );
}

/** The strongest color its words have, since most sites write a lot in a quieter one. */
function readInk(words: readonly Words[], page: string): string | null {
  const inks: Votes = new Map();

  for (const { ink, length, page: under, size } of words) {
    if (under === page && size >= TEXT.smallest) {
      vote(inks, ink, length * (size >= TITLE.smallest ? FIRST_SCREEN : 1));
    }
  }

  const ranked = rank(inks);
  const least = (ranked[0]?.weight ?? 0) * RARE_INK;

  const [ink] = ranked
    .filter(
      ({ answer, weight }) =>
        weight > least && tintOf(answer) < GRAYEST_INK && contrastOf(answer, page) >= READABLE,
    )
    .toSorted((one, other) => contrastOf(other.answer, page) - contrastOf(one.answer, page));

  return ink?.answer ?? null;
}

type Press = { corner: number; fill: string; weight: number };

/** `8px`, `50%`, or one length for each axis, as a share of the button's height. */
function toCorner(radius: string, height: number): number {
  const [across = ""] = radius.split(" ");

  const share = across.endsWith("%")
    ? Number(across.slice(0, -1)) / PERCENT
    : cssNumber(across) / height;

  return Math.min(share || 0, HALF);
}

function toPress(element: Element, { page, paint }: { page: string; paint: Paint }): Press | null {
  const box = element.getBoundingClientRect();
  const { height, width } = BUTTON;
  const label = element instanceof HTMLInputElement ? element.value : element.textContent.trim();

  if (
    box.height < height.min ||
    box.height > height.max ||
    box.width < width.min ||
    box.width > width.max ||
    label.length === 0 ||
    label.length > BUTTON.letters
  ) {
    return null;
  }

  const { backgroundColor, borderTopLeftRadius } = getComputedStyle(element);
  const { alpha, hex } = paint(backgroundColor);
  const under = pageUnder(element.parentElement, paint) ?? page;

  if (alpha < SOLID || contrastOf(hex, under) < STANDS_OUT) {
    return null;
  }

  return {
    corner: toCorner(borderTopLeftRadius, box.height),
    fill: hex,
    weight: (box.top < innerHeight ? FIRST_SCREEN : 1) * (contrastOf(hex, page) > STRONG ? 2 : 1),
  };
}

/** The main button. Among the ones a site uses often, a colored one is what it's known by. */
function readButton(page: string, paint: Paint): { corner: number | null; fill: string | null } {
  const presses = [...document.querySelectorAll("a,button,[role=button],input[type=submit]")]
    .filter((element) => !element.closest(OVERLAYS) && isShown(element))
    .map((element) => toPress(element, { page, paint }))
    .filter((press) => press !== null);

  const fills: Votes = new Map();

  for (const { fill, weight } of presses) {
    vote(fills, fill, weight);
  }

  const ranked = rank(fills);
  const common = ranked.filter(({ weight }) => weight >= (ranked[0]?.weight ?? 0) * COMMON_FILL);
  const main = common.find(({ answer }) => tintOf(answer) > TINTED) ?? common[0];
  const corners: Votes = new Map();

  for (const { corner, fill, weight } of presses) {
    if (fill === main?.answer) {
      vote(corners, corner.toFixed(2), weight);
    }
  }

  const [corner] = rank(corners);
  return { corner: corner ? Number(corner.answer) : null, fill: main?.answer ?? null };
}

/** The typeface first, then how it's set: one title at three sizes has three spacings. */
function pickFace(words: readonly Words[], weigh: (words: Words) => number): SeenFace | null {
  const families: Votes = new Map();

  for (const word of words) {
    vote(families, word.style.fontFamily, weigh(word));
  }

  const family = rank(families)[0]?.answer;
  const settings: Votes = new Map();

  for (const word of words) {
    if (word.style.fontFamily === family) {
      const tracking = cssNumber(word.style.letterSpacing) / word.size;
      vote(settings, `${word.style.fontWeight} ${tracking.toFixed(3)}`, weigh(word));
    }
  }

  const [weight = "", tracking = ""] = rank(settings)[0]?.answer.split(" ") ?? [];
  return family ? { family, tracking: Number(tracking), weight: Number(weight) } : null;
}

/** Called in the page by its name. @public */
export function readLook(): SeenLook {
  const paint = createPainter();
  const words = readWords(paint);
  const page = readPage(words, paint);
  const { corner, fill } = readButton(page, paint);

  const body = words.filter(
    ({ length, size }) => length > TEXT.shortest && size >= TEXT.smallest && size <= TEXT.largest,
  );

  const titles = words.filter(
    ({ length, size }) => length > TITLE.shortest && size >= TITLE.smallest,
  );

  return {
    body: pickFace(body, ({ length }) => length),
    colors: { button: fill, page, text: readInk(words, page) },
    corner,
    // oxlint-disable-next-line unicorn/prefer-dom-node-text-content -- Only the letters a reader sees count.
    letters: document.body.innerText.length,
    title: pickFace(
      titles,
      ({ length, size, top }) => length * size ** 2 * (top < innerHeight ? FIRST_SCREEN : 1),
    ),
    titles: words.filter(({ size }) => size >= HEADING_SIZE).length,
  };
}
