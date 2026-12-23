import "server-only";
import { CULTURE_LESSONS, findPathFlaws } from "./brand-answer-rules";
import template from "./write-brand-culture.prompt.md";
import { type BrandPathOptions, writeBrandPath } from "./write-brand-path";

export type WriteBrandCultureParams = BrandPathOptions & {
  company: string;
  /** What the company wrote about how it works, and nothing else. */
  pages: string;
};

/**
 * On 6 cases from 4 invented companies in 4 languages (22 Dec 2026), read side by side: Haiku's
 * lessons were the most concrete, in 5 s for a tenth of Terra's price, and Luna left out a habit.
 */
const CHAIN = ["anthropic/claude-haiku-5.5", "openai/gpt-6.1-terra", "openai/gpt-6-luna"] as const;

/** How a company works, in lessons every one of its jobs shares. */
export function writeBrandCulture({ company, pages, ...options }: WriteBrandCultureParams) {
  return writeBrandPath({
    ...options,
    chain: CHAIN,
    findFlaws: ({ lessons }) => findPathFlaws({ ...CULTURE_LESSONS, lessons }),
    input: { COMPANY: company, PAGES: pages },
    maxLessons: CULTURE_LESSONS.max,
    task: "write-brand-culture",
    template,
  });
}
