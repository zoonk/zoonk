import "server-only";
import template from "./answer-brand-problem.prompt.md";
import { MAX_ANSWER_LESSONS, findBrandAnswerFlaws } from "./brand-answer-rules";
import { type BrandPathOptions, writeBrandPath } from "./write-brand-path";

export type AnswerBrandProblemParams = BrandPathOptions & {
  company: string;
  /** Pages the company publishes, as text; empty when it has almost nothing online. */
  pages: string;
  /** The need in general words, never one person's. */
  problem: { summary: string; title: string };
  products: readonly { line: string; name: string }[];
};

/**
 * On 10 needs in 5 languages (22 Dec 2026), Terra and Luna both passed every code check. Read side by
 * side, Terra's lessons were the more concrete, and it answered in less than half of Luna's time for
 * under a cent. No blind comparison has run yet.
 */
const CHAIN = ["openai/gpt-6.1-terra", "openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

/**
 * Shared by everyone with the need: its input holds only the general problem and what the company
 * publishes.
 */
export function answerBrandProblem({
  company,
  pages,
  problem,
  products,
  ...options
}: AnswerBrandProblemParams) {
  return writeBrandPath({
    ...options,
    chain: CHAIN,
    findFlaws: findBrandAnswerFlaws,
    input: {
      COMPANY: company,
      NEED: problem.title,
      PAGES: pages || "(The company has no page that describes how its products work.)",
      PRODUCTS: products.map(({ line, name }) => `- ${name}: ${line}`).join("\n"),
      SITUATION: problem.summary,
    },
    maxLessons: MAX_ANSWER_LESSONS,
    task: "answer-brand-problem",
    template,
  });
}
