import { getCompanyInk } from "./company-ink";
import { getContrast, mixColors } from "./hex-color";

export type LookColors = { button: string; page: string; text: string };

export type LookFace = "mono" | "sans" | "serif";

export type DrawnFont = {
  files: {
    format: "opentype" | "truetype" | "woff" | "woff2";
    /** From one code point to another. Null for every letter it has. */
    letters: [number, number][] | null;
    url: string;
    weights: { from: number; to: number };
  }[];
  id: string;
  /** What its letters take up, as shares of their size, so the face before them can take the same. */
  metrics: { ascent: number; descent: number; lineGap: number; width: number };
};

export type DrawnLook = {
  colors: LookColors;
  /** A button's, in px. */
  corner: number | "pill";
  /** For whoever asks for dark. Null keeps `colors` for everyone. */
  dark: LookColors | null;
  text: { font: DrawnFont | null; kind: LookFace };
  title: { font: DrawnFont | null; kind: LookFace; tracking: number; weight: number };
};

/** A page of a company's own, which wears its look. Where one isn't on screen, such as a login, our design is back. */
export const LOOK_PROPS = { "data-company-look": "" };
export const LOOKED_PAGE = ":root:has([data-company-look])";

type Variables = Record<`--${string}` | "color-scheme", string>;

/** Beside buttons round at their ends, what a page holds is still a box. */
const BOX_BESIDE_PILLS = 14;

const READABLE = 4.5;
/** A line, a ring or a mark is seen from here. */
const VISIBLE = 3;
/** Two colors closer than this look like one. */
const APART = 1.5;
const STEPS = 20;

/** How far a button's color moves, unseen, so the words people expect on it can be read. */
const LEAST_MOVE = 0.02;
const MOVES = 5;
const HOVER = 0.12;

/** How much of the text's color goes into each quieter one. */
const SHARES = {
  border: 0.12,
  darkPanel: 0.09,
  faint: 0.56,
  field: 0.22,
  muted: 0.62,
  panel: 0.06,
  raised: 0.03,
  soft: 0.14,
  strong: 0.11,
};

const EM_SHARE = 1000;
const PERCENT = 100;
const HEX = 16;

/** Our own colors that mean something, a chart's and code's included, by day and by night. No look ever changes them. */
export const LOOK_MEANINGS = {
  dark: {
    "--destructive": "oklch(0.74 0.15 6)",
    "--destructive-text": "oklch(0.76 0.15 6)",
    "--selected-tint": "color-mix(in srgb, var(--selected) 9%, transparent)",
    "--success": "oklch(0.77 0.11 248)",
    "--success-text": "var(--success)",
    "--viz-highlight": "oklch(0.84 0.13 80)",
    "--viz-highlight-soft": "var(--color-amber-950)",
    "--viz-highlight-text": "var(--viz-highlight)",
    "--viz-secondary": "oklch(0.8 0.13 325)",
    "--viz-secondary-soft": "var(--color-fuchsia-950)",
    "--viz-secondary-text": "var(--viz-secondary)",
    "--viz-series-4": "oklch(0.66 0.16 145)",
    "--viz-series-5": "oklch(0.58 0.03 260)",
    "--viz-series-6": "oklch(0.52 0.14 40)",
    "--viz-step-1": "oklch(0.38 0.05 182)",
    "--viz-step-2": "oklch(0.5 0.075 182)",
    "--viz-step-3": "oklch(0.62 0.09 182)",
    "--viz-step-4": "oklch(0.75 0.105 182)",
    "--viz-step-5": "oklch(0.87 0.1 182)",
    "--warning": "oklch(0.83 0.12 80)",
    "--warning-text": "var(--warning)",
  },
  light: {
    "--destructive": "oklch(0.65 0.19 6)",
    "--destructive-text": "oklch(0.5 0.2 4)",
    "--selected-tint": "color-mix(in srgb, var(--selected) 6%, transparent)",
    "--success": "oklch(0.66 0.14 252)",
    "--success-text": "oklch(0.476 0.15 255)",
    "--viz-highlight": "oklch(0.6 0.13 62)",
    "--viz-highlight-soft": "var(--color-amber-100)",
    "--viz-highlight-text": "oklch(0.47 0.11 62)",
    "--viz-secondary": "oklch(0.56 0.19 325)",
    "--viz-secondary-soft": "var(--color-fuchsia-100)",
    "--viz-secondary-text": "oklch(0.5 0.19 325)",
    "--viz-series-4": "oklch(0.48 0.13 120)",
    "--viz-series-5": "oklch(0.32 0.03 260)",
    "--viz-series-6": "oklch(0.42 0.12 40)",
    "--viz-step-1": "oklch(0.9 0.05 185)",
    "--viz-step-2": "oklch(0.8 0.075 185)",
    "--viz-step-3": "oklch(0.69 0.095 185)",
    "--viz-step-4": "oklch(0.57 0.1 185)",
    "--viz-step-5": "oklch(0.45 0.085 185)",
    "--warning": "oklch(0.74 0.14 70)",
    "--warning-text": "oklch(0.482 0.11 60)",
  },
} as const;

const SYSTEM_FACES: Record<LookFace, string> = {
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  sans: "ui-sans-serif, system-ui, sans-serif",
  serif: 'ui-serif, Georgia, "Times New Roman", serif',
};

/**
 * A face every device has, and what an average letter of it takes up, to size it like the one that
 * is on its way.
 */
const STAND_INS: Record<LookFace, { local: string; width: number }> = {
  mono: { local: "Courier New", width: 0.6001 },
  sans: { local: "Arial", width: 0.4563 },
  serif: { local: "Times New Roman", width: 0.4172 },
};

const isDark = (page: string) => getContrast(page, "#ffffff") > getContrast(page, "#000000");

/** The color itself, or the nearest one toward black or white that can be read on `page`'s parts. */
function reach({
  color,
  page,
  under = () => page,
}: {
  color: string;
  page: string;
  /** The part it sits on, which its own color may tint. */
  under?: (color: string) => string;
}): string {
  const end = isDark(page) ? "#ffffff" : "#000000";

  const found = Array.from({ length: STEPS + 1 }, (_, step) =>
    mixColors(end, color, step / STEPS),
  ).find((moved) => getContrast(moved, under(moved)) >= READABLE);

  return found ?? end;
}

/**
 * The company's button with the words most brands would put on it. A blue a shade too light for
 * white gets that shade; an orange would need too much, so it stays itself under black.
 */
function getButton(color: string): { fill: string; hover: string; label: string } {
  const usual = getCompanyInk(color);
  const other = usual === "#ffffff" ? "#000000" : "#ffffff";

  const fill = Array.from({ length: MOVES + 1 }, (_, move) =>
    mixColors(other, color, move * LEAST_MOVE),
  ).find((moved) => getContrast(usual, moved) >= READABLE);

  // It moves away from its words under a pointer, never toward them.
  return fill
    ? { fill, hover: mixColors(other, fill, HOVER), label: usual }
    : { fill: color, hover: mixColors(usual, color, HOVER), label: other };
}

/** What a company's three colors make of each of ours. */
function getColors({ button, page, text }: LookColors): Variables {
  const dark = isDark(page);
  const toPanel = (ink: string) => mixColors(ink, page, dark ? SHARES.darkPanel : SHARES.panel);
  const ink = reach({ color: text, page, under: toPanel });
  const over = (share: number) => mixColors(ink, page, share);
  const panel = toPanel(ink);
  const raised = dark ? over(SHARES.raised) : page;

  // A yellow line would vanish on white, so what's drawn thin takes the text's color there.
  const line = getContrast(button, page) >= VISIBLE ? button : ink;
  const press = getButton(button);

  return {
    "--accent": panel,
    "--accent-foreground": ink,
    "--background": page,
    "--border": over(SHARES.border),
    "--card": raised,
    "--card-foreground": ink,
    "--faint": reach({ color: over(SHARES.faint), page }),
    "--foreground": ink,
    "--ground": over(SHARES.raised),
    "--input": over(SHARES.field),
    "--muted": panel,
    "--muted-foreground": reach({ color: over(SHARES.muted), page, under: () => panel }),
    "--popover": raised,
    "--popover-foreground": ink,
    "--primary": press.fill,
    "--primary-foreground": press.label,
    "--primary-hover": press.hover,
    // Around a button in the company's own screens, which wears its color: never in that color.
    "--product-ring": getContrast(button, ink) >= APART ? ink : "var(--viz-step-4)",
    "--progress": line,
    "--ring": line,
    "--secondary": panel,
    "--secondary-foreground": ink,
    "--surface-3": over(SHARES.strong),
    "--viz-accent": line,
    "--viz-accent-soft": mixColors(line, page, SHARES.soft),
    "--viz-accent-text": reach({ color: line, page }),
    ...LOOK_MEANINGS[dark ? "dark" : "light"],
    // A shared piece's `light-dark()` follows the page, not the device: our build writes it as these two.
    "--lightningcss-dark": dark ? "initial" : " ",
    "--lightningcss-light": dark ? " " : "initial",
    "color-scheme": dark ? "dark" : "light",
  };
}

/** The page's own color, its words' and its quieter words', for a picture of the page. */
export function getLookInks({ colors }: DrawnLook): { ink: string; muted: string; page: string } {
  const { "--foreground": ink = "", "--muted-foreground": muted = "" } = getColors(colors);
  return { ink, muted, page: colors.page };
}

/** The look on paper, which is white whatever a screen is. A dark page's color is what it's written in. */
export function toPaperLook(look: DrawnLook): DrawnLook {
  const { button, page, text } = look.colors;
  const colors = { button, page: "#ffffff", text: isDark(page) ? page : text };
  return { ...look, colors, dark: null };
}

function writeRule(selector: string, variables: Partial<Variables>): string {
  const lines = Object.entries(variables).map(([name, value]) => `${name}:${value}`);
  return `${selector}{${lines.join(";")}}`;
}

const toPercent = (share: number) => `${(share * PERCENT).toFixed(2)}%`;

const toHex = (codePoint: number) => codePoint.toString(HEX);

function writeRange(letters: DrawnFont["files"][number]["letters"]): string {
  const ranges = letters?.map(([from, to]) => `U+${toHex(from)}-${toHex(to)}`);
  return ranges ? `unicode-range:${ranges.join(",")};` : "";
}

type Face = { font: DrawnFont | null; kind: LookFace };

/** Its own on a page, where a look can stand beside another one. */
const nameFace = ({ id }: DrawnFont) => `Company ${id}`;
const nameStandIn = (font: DrawnFont, kind: LookFace) => `${nameFace(font)} ${kind}`;

/** The company's face, then one every device has at the same measures, so no line moves as it arrives. */
function writeFace({ font, kind }: Face): string[] {
  if (!font) {
    return [];
  }

  const files = font.files.map(
    ({ format, letters, url, weights }) =>
      `@font-face{font-family:"${nameFace(font)}";font-style:normal;font-display:swap;font-weight:${weights.from} ${weights.to};${writeRange(letters)}src:url("${url}") format("${format}")}`,
  );

  const { local, width } = STAND_INS[kind];
  const { ascent, descent, lineGap, width: own } = font.metrics;
  const size = own / width;

  const standIn = `@font-face{font-family:"${nameStandIn(font, kind)}";src:local("${local}");size-adjust:${toPercent(size)};ascent-override:${toPercent(ascent / size)};descent-override:${toPercent(descent / size)};line-gap-override:${toPercent(lineGap / size)}}`;

  return [...files, standIn];
}

/** What a stylesheet needs before anything is written in these faces, each file named once. */
export function getFaceSheet(faces: readonly Face[]): string {
  return [...new Set(faces.flatMap((face) => writeFace(face)))].join("\n");
}

export function getFaceStack({ font, kind }: Face): string {
  return font
    ? `"${nameFace(font)}", "${nameStandIn(font, kind)}", ${SYSTEM_FACES[kind]}`
    : SYSTEM_FACES[kind];
}

const CALM = "(prefers-contrast:no-preference)";

/** Our own design's colors, for a sample of a page that has no look, by day or by night. */
export const OUR_COLORS = {
  dark: { button: "#ebebed", page: "#0a0a0b", text: "#ebebed" },
  light: { button: "#121214", page: "#ffffff", text: "#121214" },
} satisfies Record<string, LookColors>;

/** Only colors, for whatever `selector` names. The letters and the corners stay the page's. */
export function getColorSheet(colors: LookColors, selector: string): string {
  return `@media ${CALM}{${writeRule(selector, getColors(colors))}}`;
}

/**
 * A company's look as a stylesheet, for whatever `selector` names. A device that asks for more
 * contrast keeps our own strict colors.
 */
export function getLookSheet(look: DrawnLook, selector: string): string {
  const { colors, corner, dark, text, title } = look;
  const words = getFaceStack(text);

  const shape: Partial<Variables> = {
    "--button-radius": corner === "pill" ? "999px" : `${corner}px`,
    // A count beside a title is one of the page's words, not one of ours.
    "--data-font": words,
    "--font-geist-sans": words,
    "--radius": `${corner === "pill" ? BOX_BESIDE_PILLS : corner}px`,
    "--title-font": getFaceStack(title),
    "--title-tracking": `${title.tracking / EM_SHARE}em`,
    "--title-weight": String(title.weight),
  };

  return [
    getFaceSheet([text, title]),
    writeRule(selector, shape),
    getColorSheet(colors, selector),
    dark &&
      `@media ${CALM} and (prefers-color-scheme:dark){${writeRule(selector, getColors(dark))}}`,
    (dark ?? isDark(colors.page)) &&
      `@media print{${writeRule(selector, getColors(toPaperLook(look).colors))}}`,
  ]
    .filter(Boolean)
    .join("\n");
}
