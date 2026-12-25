import { type CourseOutlineParams } from "@zoonk/ai/tasks/curriculum/course-outline";
import { type Organization, type Product, type ProductRelease } from "@zoonk/db";
import { formatReleaseDate } from "./current-release";

type PromptProduct = NonNullable<CourseOutlineParams["product"]>;

export const COURSE_PRODUCT_SELECT = {
  with: {
    product: { columns: { name: true }, with: { organization: { columns: { name: true } } } },
    productRelease: { columns: { name: true, releasedAt: true, releasedMonthOnly: true } },
  },
} as const;

type CourseProduct = {
  product: (Pick<Product, "name"> & { organization: Pick<Organization, "name"> }) | null;
  productRelease: Pick<ProductRelease, "name" | "releasedAt" | "releasedMonthOnly"> | null;
};

/** What a product course's outline and lessons are written for; null for any other course. */
export function toPromptProduct(course: CourseProduct): PromptProduct | null {
  const { product, productRelease } = course;

  if (!product) {
    return null;
  }

  return {
    brand: product.organization.name,
    name: product.name,
    release: productRelease && {
      name: productRelease.name,
      releasedOn: formatReleaseDate(productRelease),
    },
  };
}
