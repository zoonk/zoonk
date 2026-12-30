import { type Filter, getListedCourseWhere } from "@zoonk/db";

/** A course written as one problem's or one opening's answer isn't a course about the product. */
export const ABOUT_A_PRODUCT = {
  brandOpenings: false,
  brandProblems: false,
} satisfies Filter<"courses">;

export function getProductCourseWhere(language?: string) {
  return getListedCourseWhere({ ...ABOUT_A_PRODUCT, ...(language && { language }) });
}
