import { randomUUID } from "node:crypto";
import {
  type Organization,
  type Product,
  type ProductRelease,
  db,
  foundRow,
  tables,
} from "@zoonk/db";
import { type FixtureAttrs, fixtureProvenance } from "./_utils/fixture-attrs";
import { organizationFixture } from "./orgs";

export async function brandFixture(attrs?: Partial<Organization>) {
  const key = randomUUID();

  return organizationFixture({
    description: "A test brand that makes test products.",
    domain: `brand-${key}.test`,
    name: "Test Brand",
    slug: `test-brand-${key}`,
    website: `https://brand-${key}.test/`,
    ...attrs,
  });
}

export async function productFixture(
  attrs: FixtureAttrs<Product> & Pick<Product, "organizationId">,
) {
  const key = randomUUID();

  return db
    .insert(tables.products)
    .values({
      description: "A test product people learn to use.",
      name: "Test Product",
      normalizedName: `testproduct${key.replaceAll("-", "")}`,
      slug: `test-product-${key}`,
      website: `https://product-${key}.test/`,
      wordsOwedAt: null,
      ...fixtureProvenance(),
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

export async function productReleaseFixture(
  attrs: FixtureAttrs<ProductRelease> & Pick<ProductRelease, "productId">,
) {
  const key = randomUUID();

  return db
    .insert(tables.productReleases)
    .values({
      name: "Test Product 1",
      normalizedName: `testproduct1${key.replaceAll("-", "")}`,
      slug: `test-product-1-${key}`,
      ...fixtureProvenance(),
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

/** What its brand's page says of a product in one language. */
export async function productWordsFixture(attrs: {
  about?: string;
  editedAt?: Date;
  language?: string;
  line: string;
  productId: string;
}) {
  await db.insert(tables.productWords).values({ language: "en", ...attrs });
}

export async function productUseFixture({
  language = "en",
  line = null,
  position = 0,
  productId,
  title,
  topicId = null,
}: {
  language?: string;
  line?: string | null;
  position?: number;
  productId: string;
  title: string;
  topicId?: string | null;
}) {
  const use = await db
    .insert(tables.productUses)
    .values({ position, productId, topicId })
    .returning()
    .then(foundRow);

  await db.insert(tables.productUseWords).values({ language, line, title, useId: use.id });
  return use;
}

/** A topic of a brand's page, with its name in each language. */
export async function brandTopicFixture({
  organizationId,
  position = 0,
  words = { en: "Getting paid" },
}: {
  organizationId: string;
  position?: number;
  words?: Record<string, string>;
}) {
  const topic = await db
    .insert(tables.brandTopics)
    .values({ organizationId, position })
    .returning()
    .then(foundRow);

  await db
    .insert(tables.brandTopicWords)
    .values(
      Object.entries(words).map(([language, name]) => ({ language, name, topicId: topic.id })),
    );

  return topic;
}

export async function followFixture(
  attrs: { followedAt?: Date; seenAt?: Date; userId: string } & (
    | { organizationId: string }
    | { productId: string }
  ),
) {
  return db.insert(tables.follows).values(attrs).returning().then(foundRow);
}
