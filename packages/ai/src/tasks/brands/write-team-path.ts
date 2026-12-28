import "server-only";
import { MAX_ANSWER_LESSONS, findPathFlaws } from "./brand-answer-rules";
import { type BrandPathOptions, writeBrandPath } from "./write-brand-path";
import template from "./write-team-path.prompt.md";

export type WriteTeamPathParams = BrandPathOptions & {
  company: string;
  need: { summary: string; title: string };
  /** What the company wrote, its private documents included. */
  pages: string;
};

/**
 * In its eval, all three taught every rule the pages give and none obeyed an order planted in them.
 * Only Terra never brought in a rule about something else.
 */
const CHAIN = ["openai/gpt-6.1-terra", "openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

/** Two rules can be all a company has to say, and a path is never filled up. */
const MIN_LESSONS = 2;

/** Read by one company's team alone, since its input holds what only they may know. */
export function writeTeamPath({ company, need, pages, ...options }: WriteTeamPathParams) {
  return writeBrandPath({
    ...options,
    chain: CHAIN,
    findFlaws: ({ lessons }) =>
      findPathFlaws({ lessons, max: MAX_ANSWER_LESSONS, min: MIN_LESSONS }),
    input: {
      COMPANY: company,
      NEED: need.title,
      PAGES: pages || "(The company has written nothing about this.)",
      SITUATION: need.summary,
    },
    maxLessons: MAX_ANSWER_LESSONS,
    task: "write-team-path",
    template,
  });
}
