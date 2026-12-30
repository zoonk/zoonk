import {
  type BrandCourse,
  type BrandProfile,
  type BrandSummary,
} from "@zoonk/core/brands/directory/contract";

type Claimed = Pick<BrandSummary, "isClaimed">;

/** With the kind the apps in the stores tell brands apart by. */
export function withBrandKind<Brand extends Claimed>(brand: Brand) {
  return { ...brand, kind: brand.isClaimed ? ("company" as const) : ("zoonk" as const) };
}

function toGuides(courses: readonly BrandCourse[]) {
  return [...Map.groupBy(courses, ({ product }) => product.id).values()].flatMap((group) =>
    group[0] ? [{ courses: group, product: group[0].product }] : [],
  );
}

/**
 * The company's courses as the apps in the stores draw them: one group without a name, and how to use
 * each product after it.
 */
function toShelves({ allCourses, id }: BrandProfile) {
  const own = allCourses.filter(({ byZoonk }) => !byZoonk);

  return own.length > 0
    ? [
        {
          courses: own.filter(({ isHowTo }) => !isHowTo),
          guides: toGuides(own.filter(({ isHowTo }) => isHowTo)),
          id,
          title: null,
        },
      ]
    : [];
}

/** A brand's page with everything the apps in the stores read of it. */
export function toStoreProfile(brand: BrandProfile) {
  return {
    ...withBrandKind(brand),
    courses: brand.allCourses
      .filter(({ byZoonk }) => byZoonk)
      .map(({ id, slug, title }) => ({ id, slug, title })),
    example: null,
    firstCourses: [],
    shelves: toShelves(brand),
  };
}
