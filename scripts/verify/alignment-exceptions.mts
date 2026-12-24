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
  /** Every size and language when left out. */
  configuration?: string;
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

/**
 * A tool's own page opens on the tool's box, whose button is filled, and closes on the goal box, in
 * every language. A dialog or a sheet over it is held to one.
 */
const TOOL_PAGES = ["/features/mind-maps", "/features/short-lessons"];

export const EXCEPTIONS: AlignmentException[] = [
  ...["/codes/us/6-rp-a-3-a", "/codes/br/ef06ma22"].map((scenario) => ({
    grantedBy: "user" as const,
    maxMeasured: 36,
    piece: "page",
    reason: "The lesson list follows the inset of the curriculum example card on both sides",
    relation: "column" as const,
    scenario,
    words: "starts 36 inside it and ends 36 short of it",
  })),
  ...TOOL_PAGES.map((scenario) => ({
    grantedBy: "user" as const,
    maxMeasured: 2,
    piece: "action",
    reason:
      'A tool page fills the tool\'s own button in its box and "Build my plan" in the closing band, a screen apart',
    relation: "one-filled" as const,
    scenario,
    words: "on page",
  })),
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
