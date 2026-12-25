import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { type Summary } from "./alignment-summary.mts";
import { PART_NAMES } from "./alignment-table.mts";

/**
 * What every platform writes for one screen and configuration, and what the one evaluator reads.
 */
/** `[x, y, width, height]` in the capture's logical units. */
export type Bounds = [number, number, number, number];

export type NotMeasured = "not measured";

export const PAGE_RULES = ["centered-lines", "cut", "line-end", "lone-word", "one-height"] as const;
export type PageRule = (typeof PAGE_RULES)[number];

export const PLATFORM_LIMITS: Record<Capture["platform"], readonly PageRule[]> = {
  android: [],
  apple: ["centered-lines", "line-end", "lone-word", "cut"],
  web: [],
};

/**
 * Every part a capture's element may be, but an area the platform couldn't read: the one list the
 * probes' type and the validator's schema both take, so what a probe writes is what's read.
 */
export const ELEMENT_PARTS = [
  ...PART_NAMES,
  "action",
  "anchor",
  "bar",
  "control",
  "cut",
  "fill",
  "group",
  "holder",
  "pinned",
  "row",
  "section-text",
  "text",
] as const;

export type CaptureElement = {
  id: string;
  piece: string;
  part: (typeof ELEMENT_PARTS)[number] | "unmeasured";
  group: string | null;
  row: string | null;
  bounds: Bounds;
  /** What it draws; null when it draws nothing, which makes it a holder of room. */
  ink: Bounds | NotMeasured | null;
  /** A text's first line, and its vertical metrics. */
  firstLine?: Bounds;
  baseline?: number | NotMeasured;
  capTop?: number | NotMeasured;
  capBottom?: number | NotMeasured;
  fontSize?: number;
  /**
   * The box `capTop` and `capBottom` bound: the face's capitals, or for a script with none
   * (Japanese, Korean) its ideographic face, read from a full-frame glyph in the same fonts.
   */
  textBox?: "capitals" | "ideographic face";
  /** An action's: drawn disabled. A disabled filled button still counts toward `one-filled`. */
  disabled?: boolean;
  /** A text's: how many lines it runs to. */
  lines?: number | NotMeasured;
  /** A note's: how many descriptions it draws, where one note holds them all (Android). */
  texts?: number | NotMeasured;
  /** A date lead opens a run of entries whose first line also holds the row's accessories. */
  role?: "date" | "words";
  type?: string;
  text?: string;
  name?: string;
  /** A group's or a row's: the edge its last drawn parts reach. */
  endEdge?: number | NotMeasured;
  /** A group's: the gap its piece lays out between rows. */
  gap?: number | NotMeasured;
  /**
   * A group's, when it is drawn at another size than it is laid out (a transform or a zoom): its
   * drawn width over its laid-out width. Its laid-out lengths and drawn positions don't compare.
   */
  layoutScale?: number;
  /** A row's: the gap its flow parent declares, which parent, and its margins before and after. */
  gapBefore?: number | NotMeasured;
  flow?: string;
  margins?: [number, number];
  /** An action's: its look, and the surface it is on ("page", or a dialog's or sheet's name). */
  variant?: string;
  surface?: string;
  controlParent?: string;
  /** A pinned bar's: the rows the browser sees under the bar on the active surface. */
  coversRows?: string[];
  /** Column sides a ghost control hangs over; its content ink must meet those edges. */
  hangEdges?: ("end" | "start")[];
  /** An action's: one of the answers to the question on the screen, which are one action together. */
  isAnswer?: boolean;
  /** An action's destination, when it is a link: the same words to the same place are one action. */
  target?: string;
  /**
   * A fill's (a drawn box that passes the page's column): the column's start and end, the frame's
   * (the page's whole room), and what it is: a row's "highlight", a "hairline", a "picture" or a
   * "box" (craft E7).
   */
  column?: [number, number];
  frame?: [number, number];
  kind?: "box" | "hairline" | "highlight" | "picture" | "tab";
  /** A state pair's anchor: the same id in both captures of one screen. */
  anchor?: string;
  /** An anchor the platform couldn't place (a node it didn't find): the pair can't measure it. */
  unplaced?: boolean;
  /** A group's: its layout runs right to left, so its start edge is the right one. */
  direction?: "ltr" | "rtl";
  /** A group's: "stack" when the platform grouped rows no piece frames; its findings are leads. */
  source?: "piece" | "picture" | "stack";
  /** A row's: the one the learner is on (current, picked), which may set its words apart. */
  current?: boolean;
  /** A group's: the pinned bar (`pinned.N`) it is drawn in, which carries it over the page. */
  pinnedIn?: string;
  /** A row's: the middle of what it lays out (inside a divider's border and its padding). */
  middle?: number | NotMeasured;
  /** A row's: its value moved under its label (large text), as the row piece does on purpose. */
  stacked?: boolean;
  /** An area the platform couldn't read (`"part": "unmeasured"`): why. */
  reason?: string;
  /** A text's: each line's words as drawn, when it wraps or ends with a separator. */
  lineTexts?: string[];
  /** A wrapped text's: whether its last line could take the word before it; false means no wrap avoids a lone word. */
  loneWordRoom?: boolean;
  /** A wrapped text's: its last line's width as a share of its widest line's, so a balanced wrap isn't a lone word. */
  lastLineShare?: number;
  /** A text's: where its lines sit in its box, by its own direction. */
  align?: "center" | "end" | "justify" | "start";
  /** A text's: a title, facts line, label or button, which never leaves one word alone. */
  textRole?: "button" | "facts" | "label" | "title";
  /** A text's: on a story's stage, a screen built centered, so its lines center when they wrap. */
  stage?: true;
  /** A cut's (what a box clips): how far its content passes the box, across and down. */
  overflow?: [number, number];
};

export type Configuration = {
  size: string;
  width: number;
  height: number;
  pointer: "keys" | "touch";
  locale: string;
  textScale: number;
  scheme: string;
};

export type Capture = {
  version: 1 | 2;
  /** Measurements completed, including when a screen has no matching text or controls. */
  measuredRules?: PageRule[];
  measured?: { parts: number; notMeasured: number };
  notMeasurable?: Partial<Record<PageRule, string>>;
  platform: "android" | "apple" | "web";
  scenario: string | null;
  screen: string;
  configuration: Configuration;
  unit: "dp" | "pt" | "px";
  scale: number;
  /**
   * The topmost dialog or sheet showing, or "page"; "not measured" when two surfaces overlap and
   * the page shows no dialog or sheet where they do, which fails `one-filled`.
   */
  activeSurface: string;
  /** False when the run reached the screen but not its scenario's proof (its words never showed). */
  reached?: boolean;
  /**
   * A gallery of the pieces shown side by side, not a screen (the design site): one filled action
   * and the page's column aren't judged.
   */
  specimen?: boolean;
  /**
   * A marketing page (the landing, the catalog and its course pages, pricing, the blog): it repeats
   * its one action in the same words by rule, so the same words count once wherever they go.
   */
  marketing?: boolean;
  /**
   * A public page (Main's `PublicPage`, the blog): its headline starts on the edge in one column,
   * where an app screen's title may center. Main says so by what it drew, since the catalog's
   * missing page is an app screen at a catalog address.
   */
  publicPage?: boolean;
  elements: CaptureElement[];
};

export type Level = "discovery" | "fail" | "not-measurable" | "not-measured";

export type AlignmentFinding = {
  /** A relation's id (`alignment-table.mts`), `one-filled`, or a discovery lead's kind. */
  rule: string;
  piece: string;
  level: Level;
  /** The same wherever the fault happens: the report lists it once with its instances. */
  message: string;
  /** This instance: the rows and what was measured. */
  detail: string;
  scenario: string | null;
  screen: string;
  configuration: string;
  measured?: number;
  unit?: string;
  holder?: string;
  exception?: string;
  /** The capture file it came from, when one run reads several (a folder that keeps an earlier run). */
  source?: string;
  /** The window's width, when a resize pass read it there (`alignment-widths.mts`). */
  width?: number;
};

export const LOCALE_PREFIX = new RegExp(
  `^/(?<locale>${SUPPORTED_LOCALES.join("|")})(?=[/?#]|$)`,
  "u",
);

/** A native screen's name has no language, query or trailing slash, so it passes through. */
export function pageOf(screen: string) {
  return (
    screen
      .replace(/[?#].*$/u, "")
      .replace(LOCALE_PREFIX, "")
      .replace(/(?<=.)\/$/u, "") || "/"
  );
}

/** What Android's capture writes for a screen its test gave no scenario. */
export const UNDECLARED_SCENARIO = "not declared";

export function configurationName({ locale, pointer, size, textScale }: Configuration) {
  return [size, pointer, locale === "en" ? "" : locale, textScale === 1 ? "" : `text ×${textScale}`]
    .filter(Boolean)
    .join(" ");
}

export type AlignmentFile = {
  captures: Capture[];
  /** The scenario ids this run was asked to capture: each must be captured, once, and known. */
  required?: string[];
  /** Leads the platform found itself (inferred groups, empty room, cut off, the state walk). */
  discovery?: AlignmentFinding[];
  /** What a resize pass found at the widths between sizes, whose captures it doesn't keep. */
  resized?: AlignmentFinding[];
  findings?: AlignmentFinding[];
  summary?: Summary;
};
