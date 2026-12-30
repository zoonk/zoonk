import {
  type BrandCourse,
  type BrandProduct,
  type BrandProfile,
  type BrandSummary,
} from "@zoonk/core/brands/directory/contract";

type Claimed = Pick<BrandSummary, "isClaimed">;

/** With the kind the apps in the stores tell brands apart by. */
export function withBrandKind<Brand extends Claimed>(brand: Brand) {
  return { ...brand, kind: brand.isClaimed ? ("company" as const) : ("zoonk" as const) };
}

const toStoreCourse = (course: BrandCourse) => ({
  ...course,
  byZoonk: true,
  isHowTo: false,
  lessons: [],
});

/** A brand's page with everything the apps in the stores read of it. */
export function toStoreProfile(brand: BrandProfile) {
  return {
    ...withBrandKind(brand),
    allCourses: brand.allCourses.map((course) => toStoreCourse(course)),
    courses: brand.allCourses.map(({ id, slug, title }) => ({ id, slug, title })),
    example: null,
    firstCourses: [],
    shelves: [],
  };
}

/** The same for one of its products. */
export function toStoreProduct(product: BrandProduct) {
  return {
    ...product,
    about: null,
    brand: withBrandKind(product.brand),
    courses: product.courses.map((course) => toStoreCourse(course)),
    howTo: [],
    uses: [],
  };
}
