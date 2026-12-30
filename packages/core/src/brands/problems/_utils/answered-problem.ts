import { type Filter } from "@zoonk/db";
import { LISTED_COURSE } from "../../academy/listed-course";
import { FOR_OUR_MODELS } from "./for-our-models";

export const OFFERED_PRODUCT = {
  product: { archivedAt: { isNull: true } },
} satisfies Filter<"brandProblemProducts">;

/**
 * A problem the company still helps with: its lessons are up, and of the products that solve it at
 * least one is still offered. Its words go to our writer.
 */
export const ANSWERED_PROBLEM = {
  ...FOR_OUR_MODELS,
  NOT: { course: { archivedAt: { isNotNull: true } } },
  OR: [{ products: false }, { products: OFFERED_PRODUCT }],
  answerable: true,
} satisfies Filter<"brandProblems">;

/**
 * A course whose lessons may be named to anyone: one on the company's page, whoever's problem leads
 * to it, or one that answers no problem at all, such as a job's. A visitor's stays in the dashboard,
 * since nobody at the company approved those words.
 */
export const PUBLIC_ANSWER = {
  OR: [{ academyCourse: LISTED_COURSE }, { academyCourse: false, brandProblems: false }],
} satisfies Filter<"courses">;
