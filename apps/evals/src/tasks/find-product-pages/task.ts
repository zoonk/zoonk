import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type FindProductPagesParams,
  type ProductPages,
  findProductPages,
} from "@zoonk/ai/tasks/research/find-product-pages";
import { TEST_CASES } from "./test-cases";

type PageField = Exclude<keyof ProductPages, "makerUrls">;

/**
 * Each address must start with one of these (a host, a path or a query); null expects none.
 * `tried` passes when the product page or any maker page does: research tries them in that order.
 */
export type FindProductPagesExpected = Partial<Record<PageField | "tried", string[] | null>>;

const MIN_SCORE = 6;
const SCORE_RANGE = 4;

function isOnSite({ sites, url }: { sites: string[]; url: string }): boolean {
  if (!URL.canParse(url)) {
    return false;
  }

  const { hostname, pathname, search } = new URL(url);
  const address = `${hostname.replace(/^www\./u, "")}${pathname}${search}`;

  return sites.some((site) => address.startsWith(site) || address.includes(`.${site}`));
}

const scorePages: TaskScorer<FindProductPagesExpected> = ({ output, testCase }) => {
  let pages: ProductPages | null = null;

  try {
    pages = JSON.parse(output) as ProductPages;
  } catch {
    pages = null;
  }

  if (!pages || !testCase.expected) {
    return createFixedScore({ conclusion: "No pages", score: MIN_SCORE });
  }

  const found = pages;

  const checks = Object.entries(testCase.expected).map(([field, sites]) => {
    const urls =
      field === "tried"
        ? [found.productUrl, ...(found.makerUrls ?? [])]
        : [found[field as PageField]];

    const present = urls.filter((url): url is string => url !== null);

    return {
      field,
      passed:
        sites === null ? present.length === 0 : present.some((url) => isOnSite({ sites, url })),
    };
  });

  const failed = checks.filter((check) => !check.passed).map((check) => check.field);

  return createFixedScore({
    conclusion: failed.length === 0 ? "None" : `Wrong: ${failed.join(", ")}`,
    score: MIN_SCORE + (SCORE_RANGE * (checks.length - failed.length)) / checks.length,
  });
};

export const findProductPagesTask: Task<
  FindProductPagesParams,
  ProductPages,
  FindProductPagesExpected
> = {
  description:
    "Find a product maker's official brand, product, docs and releases pages, and the learner's release page",
  generate: findProductPages,
  id: "find-product-pages",
  name: "Find product pages",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code: the pages product research reads",
    reason: "These pages feed a product many learners share; wrong pages aren't worth the saving",
    waits: "A learner waits by default",
  },
  score: scorePages,
  testCases: TEST_CASES,
};
