import "server-only";
import { findPathFlaws, getOpeningLessons } from "./brand-answer-rules";
import { type BrandPathOptions, writeBrandPath } from "./write-brand-path";
import template from "./write-opening-path.prompt.md";

export type WriteOpeningPathParams = BrandPathOptions & {
  /** What the posting expects of whoever applies; null when they start from zero. */
  applicantsKnow: string | null;
  company: string;
  /** Titles of the lessons on how the company works, which come before these. */
  cultureLessons: readonly string[];
  /** The company's own product pages. */
  pages: string;
  /** The posting's own text. */
  posting: string;
  products: readonly { line: string; name: string }[];
  title: string;
};

/**
 * On 3 jobs read 3 times each (22 Dec 2026), Terra never taught a culture lesson again and covered
 * each job for under a cent. Haiku, at a tenth of that, repeated one in a run of three, and Luna wrote
 * only 3 lessons before the interview for half of its jobs.
 */
const CHAIN = ["openai/gpt-6.1-terra", "anthropic/claude-haiku-5.5", "openai/gpt-6-luna"] as const;

/** Shared by everyone who prepares for the job: its input holds only what the company published. */
export function writeOpeningPath({
  applicantsKnow,
  company,
  cultureLessons,
  pages,
  posting,
  products,
  title,
  ...options
}: WriteOpeningPathParams) {
  const { max, min } = getOpeningLessons(cultureLessons.length);

  return writeBrandPath({
    ...options,
    chain: CHAIN,
    findFlaws: ({ lessons }) => findPathFlaws({ lessons, max, min }),
    input: {
      APPLICANTS_KNOW: applicantsKnow ?? "(Nothing. They start from zero.)",
      COMPANY: company,
      CULTURE_LESSONS: cultureLessons.map((lesson) => `- ${lesson}`).join("\n") || "(None.)",
      JOB: title,
      LESSON_COUNT: `${min} to ${max}`,
      PAGES: pages || "(The company has no page that describes how its products work.)",
      POSTING: posting,
      PRODUCTS: products.map(({ line, name }) => `- ${name}: ${line}`).join("\n") || "(None.)",
    },
    maxLessons: max,
    task: "write-opening-path",
    template,
  });
}
