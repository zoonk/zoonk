import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { findCourseProductLink } from "./goal-product-link";

async function storedProduct() {
  const brand = await brandFixture();
  const product = await productFixture({ organizationId: brand.id });
  const release = await productReleaseFixture({ productId: product.id });
  return { brand, product, release };
}

describe(findCourseProductLink, () => {
  it("links a goal started from a pinned course to its release, and from a main course to none", async () => {
    const [user, { brand, product, release }] = await Promise.all([userFixture(), storedProduct()]);

    const [pinned, main] = await Promise.all(
      [true, false].map((isPinned) =>
        courseFixture({
          isPinned,
          organizationId: brand.id,
          productId: product.id,
          productReleaseId: release.id,
        }),
      ),
    );

    const goals = await Promise.all(
      [pinned, main].map((course) => goalFixture({ primaryCourseId: course?.id, userId: user.id })),
    );

    await expect(
      Promise.all(goals.map((goal) => findCourseProductLink(goal.id))),
    ).resolves.toStrictEqual([
      { productId: product.id, productReleaseId: release.id },
      { productId: product.id, productReleaseId: null },
    ]);
  });
});
