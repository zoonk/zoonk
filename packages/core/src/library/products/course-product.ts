import { type CourseOutlineParams } from "@zoonk/ai/tasks/curriculum/course-outline";
import "server-only";
import { type Product, type ProductRelease, prisma, related } from "@zoonk/db";
import { formatReleaseDate } from "./current-release";

type PromptProduct = NonNullable<CourseOutlineParams["product"]>;

/** A course with its product and the release it follows, for `toPromptProduct`. */
export const withCourseProduct = prisma.orm.public.Course.fragment((courses) =>
  courses
    .include("product", (product) =>
      product.select("name").include("organization", (organization) => organization.select("name")),
    )
    .include("productRelease", (release) =>
      release.select("name", "releasedAt", "releasedMonthOnly"),
    ),
);

type CourseProduct = {
  product: (Pick<Product, "name"> & { organization: { name: string } | null }) | null;
  productRelease: Pick<ProductRelease, "name" | "releasedAt" | "releasedMonthOnly"> | null;
};

/** What a product course's outline and lessons are written for; null for any other course. */
export function toPromptProduct(course: CourseProduct): PromptProduct | null {
  const { product, productRelease } = course;

  if (!product) {
    return null;
  }

  return {
    brand: related(product.organization).name,
    name: product.name,
    release: productRelease && {
      name: productRelease.name,
      releasedOn: formatReleaseDate(productRelease),
    },
  };
}
