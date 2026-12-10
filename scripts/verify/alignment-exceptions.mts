import { type PAGE_RULES } from "./alignment-capture.mts";
import androidBaseline from "./alignment-exceptions-android.json" with { type: "json" };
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

function androidExceptions(): AlignmentException[] {
  return androidBaseline.map(({ relation, ...entry }) => {
    switch (relation) {
      case "cut":
      case "end-edge":
      case "lone-word":
      case "one-height":
      case "text-column":
        return { ...entry, relation };
      default:
        throw new Error(`Invalid Android alignment exception rule: ${relation}`);
    }
  });
}

export const EXCEPTIONS: AlignmentException[] = [
  {
    configuration: "laptop keys pt",
    issue: 2896,
    maxMeasured: 2,
    piece: "action",
    reason: 'Pricing fills both "Subscribe" and "Build my plan" on one page, on main too',
    relation: "one-filled",
    scenario: "/pt/pricing",
    words: "Assinar",
  },
  {
    configuration: "phone touch pt",
    issue: 2896,
    maxMeasured: 2,
    piece: "action",
    reason: 'Pricing fills both "Subscribe" and "Build my plan" on one page, on main too',
    relation: "one-filled",
    scenario: "/pt/pricing",
    words: "Assinar",
  },
  {
    configuration: "laptop keys",
    issue: 2896,
    maxMeasured: 2,
    piece: "action",
    reason: 'Pricing fills both "Subscribe" and "Build my plan" on one page, on main too',
    relation: "one-filled",
    scenario: "/pricing",
    words: "Subscribe",
  },
  {
    configuration: "phone touch",
    issue: 2896,
    maxMeasured: 2,
    piece: "action",
    reason: 'Pricing fills both "Subscribe" and "Build my plan" on one page, on main too',
    relation: "one-filled",
    scenario: "/pricing",
    words: "Subscribe",
  },
  {
    configuration: "phone touch en-US",
    issue: 3079,
    maxMeasured: 1564,
    piece: "page",
    reason:
      "Android's goal box scrolls a goal past its line cap with no sign it continues, on main too",
    relation: "cut",
    scenario: "CharactersLeftScreenshots.goalBoxNearLimit",
  },
  {
    configuration: "phone touch en-US",
    issue: 3079,
    maxMeasured: 172,
    piece: "page",
    reason:
      "Android's question panel scrolls a question past its line cap with no sign it continues, on main too",
    relation: "cut",
    scenario: "CharactersLeftScreenshots.questionPanelNearLimit",
  },
  {
    configuration: "phone touch en-US",
    issue: 3315,
    maxMeasured: 1489,
    piece: "page",
    reason: "Android's answer field scrolls a long answer with no sign it continues, on main too",
    relation: "cut",
    scenario: "04-writing-may-not-fit",
  },
  {
    configuration: "phone touch en-US",
    issue: 3315,
    maxMeasured: 2977,
    piece: "page",
    reason: "Android's answer field scrolls a long answer with no sign it continues, on main too",
    relation: "cut",
    scenario: "04-writing-over-limit",
  },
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
    issue: 3774,
    maxMeasured: 50,
    piece: "list-group",
    reason: "Apple's Today rows keep an empty 44 pt slot for a menu they don't have, on main too",
    relation: "end-edge",
    scenario: "goal-connection-today",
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
    configuration: "laptop keys",
    issue: 2944,
    maxMeasured: null,
    piece: "page",
    reason:
      "An out-of-plan subject's facts line wraps in the meter's column on the Plan, on main too",
    relation: "lone-word",
    scenario: "/plan",
  },
  {
    configuration: "laptop keys pt",
    issue: 2955,
    maxMeasured: null,
    piece: "page",
    reason: "A two-line phase name on the Plan's roadmap leaves one word alone, on main too",
    relation: "lone-word",
    scenario: "/pt/plan",
  },
  {
    configuration: "phone touch pt",
    issue: 3133,
    maxMeasured: null,
    piece: "page",
    reason:
      "A balanced phase row title on the Plan's path leaves its last long word alone on a phone, on main too",
    relation: "lone-word",
    scenario: "/pt/plan",
  },
  {
    configuration: "phone touch en-US",
    issue: 3006,
    maxMeasured: null,
    piece: "page",
    reason:
      "A long dialogue match card wraps greedily and leaves one word alone on Android, on main too",
    relation: "lone-word",
    scenario: "review-midway",
  },
  {
    configuration: "phone touch en-US",
    issue: 3006,
    maxMeasured: null,
    piece: "page",
    reason:
      "A long dialogue match card wraps greedily and leaves one word alone on Android, on main too",
    relation: "lone-word",
    scenario: "review-checked-after-a-miss",
  },
  {
    configuration: "phone touch en-US text ×2",
    issue: 3133,
    maxMeasured: null,
    piece: "page",
    reason: "A Plan path row's balanced title leaves one long word alone at 2× text, on main too",
    relation: "lone-word",
    scenario: "PlanFinishScreenshots.phoneAtTwiceTheFontSize",
    words: "Greetings and introductions",
  },
  {
    configuration: "phone touch en-US text ×2",
    issue: 3133,
    maxMeasured: null,
    piece: "page",
    reason: "The level row's balanced helper leaves one long word alone at 2× text, on main too",
    relation: "lone-word",
    scenario: "OnboardingScreenshots.finishPhoneAtTwiceTheFontSize",
    words: "Everyday conversations",
  },
  {
    configuration: "phone touch fr text ×2",
    issue: 3133,
    maxMeasured: null,
    piece: "page",
    reason: "The Plan's placement test row leaves one long word alone at 2× text, on main too",
    relation: "lone-word",
    scenario: "plan.path",
    words: "Teste tes connaissances",
  },
  {
    configuration: "phone touch fr text ×2",
    issue: 3133,
    maxMeasured: null,
    piece: "page",
    reason: "The Plan's placement test row leaves one long word alone at 2× text, on main too",
    relation: "lone-word",
    scenario: "/fr/plan",
    words: "Teste tes connaissances",
  },
  {
    configuration: "laptop keys text ×2",
    issue: 3636,
    maxMeasured: 720,
    piece: "page",
    reason: "Today's two-column cards leave a lone last card in half a row at 2× text, on main too",
    relation: "column",
    scenario: "today.start",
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
    issue: 3771,
    maxMeasured: 63,
    piece: "page",
    reason:
      "The verdict bar's save word wraps out of its one-line row beside a long verdict on purpose, leaving the glyph; the cut check reads it as cut, on main too",
    relation: "cut",
    scenario: "/preview",
    words: "Saved Saved to your mistakes",
  },
  {
    configuration: "phone touch pt text ×2",
    issue: 2331,
    maxMeasured: 36,
    piece: "page",
    reason:
      "At twice the text size the lesson bar's Continuar wraps and outgrows the buddy button, on main too",
    relation: "one-height",
    scenario: "/pt/learn/01a24649-c995-7002-a010-245b2e770dd6",
  },
  ...androidExceptions(),
  {
    configuration: "phone touch",
    issue: 4009,
    maxMeasured: 28,
    piece: "list-group",
    reason: "The CLI login grant list ends its one chevron-less value past the others, on main too",
    relation: "end-edge",
    scenario: "/device",
  },
  {
    configuration: "laptop keys",
    issue: 4009,
    maxMeasured: 28,
    piece: "list-group",
    reason: "The CLI login grant list ends its one chevron-less value past the others, on main too",
    relation: "end-edge",
    scenario: "/device",
  },
  {
    configuration: "laptop keys",
    issue: 4009,
    maxMeasured: 384,
    piece: "page",
    reason: "The CLI login grant list sits in a narrow column inside the page's, on main too",
    relation: "column",
    scenario: "/device",
  },
];
