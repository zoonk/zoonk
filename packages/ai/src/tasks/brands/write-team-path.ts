import "server-only";
import { type HouseWords, hasHouseWords, toHouseWordsInput } from "../_utils/house-words";
import { MAX_ANSWER_LESSONS, findPathFlaws } from "./brand-answer-rules";
import { type BrandPathOptions, writePathWithRules } from "./write-brand-path";
import template from "./write-team-path.prompt.md";

export type WriteTeamPathParams = BrandPathOptions & {
  company: string;
  /** Each lesson is taught on one drawing, so it holds one idea. */
  drawn?: boolean;
  /** The words that company uses and avoids. */
  houseWords?: HouseWords;
  need: { summary: string; title: string };
  /** What the company wrote, its private documents included. */
  pages: string;
  /** Every rule of those pages, when they were listed first, so none is left to be noticed. */
  rules?: readonly string[];
};

/**
 * In its eval, all three taught every rule the pages give and none obeyed an order planted in them.
 * Only Terra never brought in a rule about something else.
 */
const CHAIN = ["openai/gpt-6.1-terra", "openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

/** Two rules can be all a company has to say, and a path is never filled up. */
const MIN_LESSONS = 2;

/** Read by one company's team alone, since its input holds what only they may know. */
export function writeTeamPath({
  company,
  drawn = false,
  houseWords,
  need,
  pages,
  rules = [],
  ...options
}: WriteTeamPathParams) {
  return writePathWithRules({
    ...options,
    chain: CHAIN,
    findFlaws: ({ lessons }) =>
      findPathFlaws({ lessons, max: MAX_ANSWER_LESSONS, min: MIN_LESSONS }),
    input: {
      COMPANY: company,
      NEED: need.title,
      PAGES: pages || "(The company has written nothing about this.)",
      ...(rules.length > 0 && {
        RULES: rules.map((rule, index) => `${index + 1}. ${rule}`).join("\n"),
      }),
      SITUATION: need.summary,
      ...toHouseWordsInput(houseWords),
    },
    maxLessons: MAX_ANSWER_LESSONS,
    rules,
    task: "write-team-path",
    template,
    variants: { drawn, houseWords: hasHouseWords(houseWords), rules: rules.length > 0 },
  });
}
