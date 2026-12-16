import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { type PAGE_RULES } from "./alignment-capture.mts";
import { type Relation } from "./alignment-table.mts";

/**
 * Exceptions to a declared relationship. A detector's correction belongs in the read itself; an
 * exception to a craft rule is the user's alone to grant, so each names who granted it, or, for a
 * failure the base's capture of the same screen has too, the open issue that tracks its fix. Each
 * names the rule, the piece, the scenario and the configuration it covers, and caps the
 * measurement at the observed magnitude.
 */
export type AlignmentException = {
  configuration: string;
  /** A categorical failure, such as a lone last word, has no numeric measurement. */
  maxMeasured: number | null;
  piece: string;
  reason: string;
  relation: Relation | "column" | "one-filled" | "text-column" | (typeof PAGE_RULES)[number];
  /** The capture's scenario, or its screen when it declares none (an Android test, a web URL). */
  scenario: string;
  /** Words of the failure's detail, so a categorical entry covers only that text on its screen. */
  words?: string;
} & ({ grantedBy: "user" } | { issue: number });

/** Every size a public page is checked at. */
const PUBLIC_SIZES = [
  "phone touch",
  "tablet touch",
  "laptop keys",
  "tablet-landscape touch",
  "desktop keys",
  "wide keys",
];

/**
 * A tool's own page opens on the tool's box, whose button is filled, and closes on the goal box, in
 * every language. A dialog or a sheet over it is held to one.
 */
const TOOL_PAGES = ["/features/mind-maps", "/features/short-lessons"];

export const EXCEPTIONS: AlignmentException[] = [
  ...TOOL_PAGES.flatMap((scenario) =>
    PUBLIC_SIZES.flatMap((size) =>
      SUPPORTED_LOCALES.map((locale) => ({
        configuration: locale === DEFAULT_LOCALE ? size : `${size} ${locale}`,
        grantedBy: "user" as const,
        maxMeasured: 2,
        piece: "action",
        reason:
          'A tool page fills the tool\'s own button in its box and "Build my plan" in the closing band, a screen apart',
        relation: "one-filled" as const,
        scenario,
        words: "on page",
      })),
    ),
  ),
  {
    configuration: "laptop keys",
    issue: 3228,
    maxMeasured: 2.2,
    piece: "page",
    reason: "Start's laptop close button's ink misses the column edge, on main too",
    relation: "column",
    scenario: "/start",
  },
  {
    configuration: "laptop keys",
    issue: 2832,
    maxMeasured: 10,
    piece: "page",
    reason: "The Plan's 10 px phase-row hover fill is read as a box on main too",
    relation: "column",
    scenario: "/plan",
  },
  {
    configuration: "phone touch",
    issue: 2929,
    maxMeasured: null,
    piece: "page",
    reason: "A far topic's row gives its title only the width its start line leaves, on main too",
    relation: "lone-word",
    scenario: "/plan/matematica-e-suas-tecnologias",
  },
  {
    configuration: "phone touch",
    issue: 3175,
    maxMeasured: 8.76,
    piece: "list-group",
    reason:
      "The exam's day rows set their duration on the title's line, not the row's center, on main too",
    relation: "line",
    scenario: "exam.detail",
  },
  {
    configuration: "laptop keys",
    issue: 3175,
    maxMeasured: 16.76,
    piece: "list-group",
    reason:
      "The exam's day rows set their duration on the title's line, not the row's center, on main too",
    relation: "line",
    scenario: "exam.detail",
  },
  {
    configuration: "phone touch",
    grantedBy: "user",
    maxMeasured: 2,
    piece: "page",
    reason:
      "The CLI login header centers its title under the centered terminal-to-account diagram; the user chose it over a start-aligned header",
    relation: "centered-lines",
    scenario: "/device",
    words: "Log in to the Zoonk CLI",
  },
  {
    configuration: "phone touch text ×2",
    grantedBy: "user",
    maxMeasured: 3,
    piece: "page",
    reason:
      "At twice the text size the CLI login header's centered title and account email wrap under the stacked diagram; the user chose the centered header",
    relation: "centered-lines",
    scenario: "/device",
  },
];
