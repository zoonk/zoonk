import "server-only";
import { CULTURE_LESSONS, findPathFlaws } from "./brand-answer-rules";
import template from "./write-brand-culture.prompt.md";
import { type BrandPathOptions, writeBrandPath } from "./write-brand-path";

export type WriteBrandCultureParams = BrandPathOptions & {
  company: string;
  /** What the company wrote about how it works, and nothing else. */
  pages: string;
};

/** How a company works, in lessons every one of its jobs shares. */
export function writeBrandCulture({ company, pages, ...options }: WriteBrandCultureParams) {
  return writeBrandPath({
    ...options,
    findFlaws: ({ lessons }) => findPathFlaws({ ...CULTURE_LESSONS, lessons }),
    input: { COMPANY: company, PAGES: pages },
    maxLessons: CULTURE_LESSONS.max,
    task: "write-brand-culture",
    template,
  });
}
