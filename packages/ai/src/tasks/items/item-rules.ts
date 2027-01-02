import { selectPromptVariants } from "../_utils/prompt-variants";
import { getOptionCharacterTarget, getScreenCharacterTarget } from "../_utils/screen-length";
import { type VisualFamily } from "../visuals/visual-schema";
import itemRulesTemplate from "./item-rules.prompt.md";
import chartRule from "./item-rules/chart.prompt.md";
import dataTableRule from "./item-rules/data-tables.prompt.md";
import drawingRequestRule from "./item-rules/drawing-request.prompt.md";
import drawnRule from "./item-rules/drawn.prompt.md";
import essayRules from "./item-rules/essay.prompt.md";
import fieldRule from "./item-rules/field.prompt.md";
import figuresRule from "./item-rules/figures.prompt.md";
import languageGoalRules from "./item-rules/language-goals.prompt.md";
import madeUpFiguresRule from "./item-rules/made-up-figures.prompt.md";
import mapRule from "./item-rules/map.prompt.md";
import matchPairsRules from "./item-rules/match-pairs.prompt.md";
import multipleChoiceRules from "./item-rules/multiple-choice.prompt.md";
import numericPictureRule from "./item-rules/numeric-pictures.prompt.md";
import numericRules from "./item-rules/numeric.prompt.md";
import orderRules from "./item-rules/order.prompt.md";
import pictureRule from "./item-rules/pictures.prompt.md";
import plotRule from "./item-rules/plot.prompt.md";
import timelineRule from "./item-rules/timeline.prompt.md";
import trueFalseRules from "./item-rules/true-false.prompt.md";
import typedQuestionRules from "./item-rules/typed-question.prompt.md";
import typedSpokenRules from "./item-rules/typed-spoken.prompt.md";
import { GENERATED_ITEM_SCHEMAS, type ItemFormat } from "./item-schemas";

export type ItemRulesScope = {
  data?: boolean;
  /** The second call that writes questions with a drawing of this family the first call asked for. */
  drawing?: VisualFamily | null;
  formats: readonly ItemFormat[];
  field: boolean;
  /** The learner's language, which sets the length targets. */
  language: string;
  languageGoal: boolean;
  mock?: boolean;
  numericEntry?: boolean;
  /** Exam questions short enough to answer in about a minute, instead of the exam's own length. */
  oneMinute?: boolean;
  /** By default when their formats can. A set's questions share the set's stimulus instead. */
  pictures?: boolean;
  severalPicks?: boolean;
  /** Excerpts of laws and guidelines are given as `SOURCES`. */
  sources?: boolean;
  /** Laws whose text couldn't be read are named in `UNREAD_LAWS`. */
  unreadLaws?: boolean;
  usedSituations?: boolean;
};

const typedRules = typedSpokenRules.replace("{{TYPED_QUESTION}}\n", () => typedQuestionRules);

const FORMAT_RULES: readonly { formats: readonly ItemFormat[]; rules: string }[] = [
  { formats: ["multipleChoice"], rules: multipleChoiceRules },
  { formats: ["trueFalse"], rules: trueFalseRules },
  { formats: ["typed", "spoken"], rules: typedRules },
  { formats: ["essay"], rules: essayRules },
  { formats: ["matchPairs"], rules: matchPairsRules },
  { formats: ["order"], rules: orderRules },
  { formats: ["numeric"], rules: numericRules },
];

const LANGUAGE_GOAL_EXCEPTION =
  ', except the language practiced in a language goal (see "Language goals")';

const LANGUAGE_GOAL_CHECK =
  " (in a language goal, the practiced language is in {{TARGET_LANGUAGE}})";

const FAMILY_RULES: Record<VisualFamily, string> = {
  chart: chartRule,
  map: mapRule,
  plot: plotRule,
  timeline: timelineRule,
};

export function visualFamilyRule(family: VisualFamily): string {
  return FAMILY_RULES[family];
}

/** How to draw one family, its figures' rules and the `DATA` rule when a table can draw it. */
function visualRulesFor({ data, family }: { data: boolean; family: VisualFamily }): string {
  const numbers = family === "chart" || family === "plot";

  return [
    FAMILY_RULES[family],
    numbers ? madeUpFiguresRule : "",
    figuresRule,
    numbers && data ? dataTableRule : "",
  ]
    .filter(Boolean)
    .map((rules) => `${rules.trim()}\n`)
    .join("");
}

function showsPictures(format: ItemFormat): boolean {
  return "image" in GENERATED_ITEM_SCHEMAS[format].shape;
}

function formatRules(formats: readonly ItemFormat[]): string {
  return FORMAT_RULES.filter((entry) => entry.formats.some((format) => formats.includes(format)))
    .map((entry) => entry.rules.trim())
    .join("\n\n");
}

function pictureRulesFor({
  data = false,
  drawing,
  formats,
  pictures = formats.some((format) => showsPictures(format)),
}: Pick<ItemRulesScope, "data" | "drawing" | "formats" | "pictures">): string {
  const visualRules = drawing
    ? [drawnRule, visualRulesFor({ data, family: drawing })]
    : [
        pictures ? drawingRequestRule : "",
        pictures ? figuresRule : "",
        pictures ? pictureRule : "",
      ];

  return [...visualRules, formats.includes("numeric") ? numericPictureRule : ""]
    .filter(Boolean)
    .map((rules) => `${rules.trim()}\n`)
    .join("");
}

function buildItemRules({
  data = false,
  drawing,
  field,
  formats,
  languageGoal,
  mock = false,
  numericEntry = false,
  oneMinute = false,
  pictures,
  severalPicks = false,
  sources = false,
  unreadLaws = false,
  usedSituations = false,
}: Omit<ItemRulesScope, "language">): string {
  const rules = itemRulesTemplate
    .replace("{{FIELD_RULE}}", () => (field ? ` ${fieldRule.trim()}` : ""))
    .replace("{{LANGUAGE_GOAL_EXCEPTION}}", () => (languageGoal ? LANGUAGE_GOAL_EXCEPTION : ""))
    .replace("{{LANGUAGE_GOALS}}\n\n", () =>
      languageGoal ? `${languageGoalRules.trim()}\n\n` : "",
    )
    .replace("{{PICTURES}}\n", () => pictureRulesFor({ data, drawing, formats, pictures }))
    .replace("{{FORMATS}}", () => formatRules(formats))
    .replace("{{LANGUAGE_GOAL_CHECK}}", () => (languageGoal ? LANGUAGE_GOAL_CHECK : ""));

  return selectPromptVariants({
    template: rules,
    variants: {
      data,
      drawn: Boolean(drawing),
      everydaySetup: !mock && !oneMinute,
      examSetup: mock || oneMinute,
      fullLength: !oneMinute,
      languageGoal,
      mock,
      noData: !data,
      noSources: !sources,
      numericEntry,
      oneMinute,
      onePick: !severalPicks,
      practice: !mock,
      requests: !drawing,
      severalPicks,
      sources,
      unreadLaws,
      usedSituations,
    },
  });
}

/** The task's own prompt may ask for the same lengths, so they're filled in both. */
export function withItemRules(taskPrompt: string, scope: ItemRulesScope): string {
  return `${taskPrompt}\n${buildItemRules(scope)}`
    .replaceAll("{{QUESTION_CHARACTERS}}", () => String(getScreenCharacterTarget(scope.language)))
    .replaceAll("{{OPTION_CHARACTERS}}", () => String(getOptionCharacterTarget(scope.language)));
}
