import { type Filter, and, not, or } from "@zoonk/db";

export const isOfferedProduct: Filter<"BrandProblemProduct"> = (offered) =>
  offered.product.some({ archivedAt: null });

/**
 * A problem the company still helps with: its lessons are up, and of the products that solve it at
 * least one is still offered.
 */
export const isAnsweredProblem: Filter<"BrandProblem"> = (problem) =>
  and(
    problem.answerable.eq(true),
    not(problem.course.some((course) => course.archivedAt.isNotNull())),
    or(problem.products.none(), problem.products.some(isOfferedProduct)),
  );

/** One new people can pick: a problem merged into another leaves its place to that one, once answered. */
const isListedProblem: Filter<"BrandProblem"> = (problem, tools) =>
  and(
    isAnsweredProblem(problem, tools),
    or(problem.mergedIntoId.isNull(), problem.mergedInto.some({ answerable: false })),
  );

/**
 * One the company put on its pages: written with the page, or added by its team. A visitor's stays in
 * the dashboard, since a page speaks for the company and nobody there approved those words.
 */
const isOnPage: Filter<"BrandProblem"> = (problem) =>
  or(problem.starterPosition.isNotNull(), problem.publishedAt.isNotNull());

/** One anyone can see and pick. */
export const isPublicProblem: Filter<"BrandProblem"> = (problem, tools) =>
  and(isListedProblem(problem, tools), isOnPage(problem, tools));

/** A course whose lessons may be named to anyone: it answers no problem that isn't on the pages. */
export const isPublicAnswer: Filter<"Course"> = (course) =>
  course.brandProblems.none((problem, tools) => not(isOnPage(problem, tools)));
