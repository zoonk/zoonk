import { getListedCourseWhere } from "@zoonk/db";

/** A course written as one problem's or one opening's answer isn't a course about the product. */
export function getProductCourseWhere(language?: string) {
  return getListedCourseWhere({
    brandOpenings: false,
    brandProblems: false,
    ...(language && { language }),
  });
}
