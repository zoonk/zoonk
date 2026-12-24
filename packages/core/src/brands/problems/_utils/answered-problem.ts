import { LISTED_COURSE } from "../../academy/listed-course";

export const OFFERED_PRODUCT = { product: { archivedAt: null } };

/**
 * A problem the company still helps with: its lessons are up, and of the products that solve it at
 * least one is still offered.
 */
export const ANSWERED_PROBLEM = {
  NOT: { course: { archivedAt: { not: null } } },
  OR: [{ products: { none: {} } }, { products: { some: OFFERED_PRODUCT } }],
  answerable: true,
};

/** One new people can pick: a problem merged into another leaves its place to that one, once answered. */
const LISTED_PROBLEM = {
  AND: [ANSWERED_PROBLEM, { OR: [{ mergedIntoId: null }, { mergedInto: { answerable: false } }] }],
};

/**
 * One the company put on its pages: written with the page, or added by its team. A visitor's stays in
 * the dashboard, since a page speaks for the company and nobody there approved those words.
 */
const ON_PAGE = { OR: [{ starterPosition: { not: null } }, { publishedAt: { not: null } }] };

/** One anyone can see and pick. */
export const PUBLIC_PROBLEM = { AND: [LISTED_PROBLEM, ON_PAGE] };

/**
 * A course whose lessons may be named to anyone: one on the company's page, whoever's problem leads
 * to it, or one that answers no problem that isn't on the pages.
 */
export const PUBLIC_ANSWER = {
  OR: [
    { academyCourse: LISTED_COURSE },
    { academyCourse: null, brandProblems: { none: { NOT: ON_PAGE } } },
  ],
};
