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

/**
 * A course whose lessons may be named to anyone: one on the company's page, whoever's problem leads
 * to it, or one that answers no problem at all, such as a job's. A visitor's stays in the dashboard,
 * since nobody at the company approved those words.
 */
export const PUBLIC_ANSWER = {
  OR: [{ academyCourse: LISTED_COURSE }, { academyCourse: null, brandProblems: { none: {} } }],
};
