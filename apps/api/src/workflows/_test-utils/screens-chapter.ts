import { type Chapter } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { brandFixture, productFixture } from "@zoonk/testing/fixtures/products";

/** A chapter whose lessons are planned screen by screen, since a product is used on its own screens. */
export async function screensChapterFixture(
  attrs: Parameters<typeof libraryChapterFixture>[0] = {},
): Promise<Chapter> {
  const brand = await brandFixture();
  const product = await productFixture({ organizationId: brand.id });
  const course = await courseFixture({ productId: product.id });
  return libraryChapterFixture({ homeCourseId: course.id, ...attrs });
}
