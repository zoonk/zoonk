import { randomUUID } from "node:crypto";
import { found, prisma } from "@zoonk/db";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { type ProductHints, findProduct } from "./find-product";
import { toNameKey } from "./product-keys";

const NOW = new Date("2026-11-06T12:00:00.000Z");

function uniqueName(prefix: string): string {
  return `${prefix} ${randomUUID().slice(0, 8)} Pro`;
}

async function storedProduct({
  aliases = [],
  name,
  website,
}: {
  aliases?: string[];
  name: string;
  website?: string;
}) {
  const brand = await brandFixture({ name: uniqueName("Brand") });

  const product = await productFixture({
    aliases: aliases.map((alias) => toNameKey(alias)),
    name,
    normalizedName: toNameKey(name),
    organizationId: brand.id,
    ...(website && { website }),
  });

  return { brand, product };
}

function hints(attrs: Partial<ProductHints> & Pick<ProductHints, "name">): ProductHints {
  return { officialDomains: [], release: null, ...attrs };
}

describe(findProduct, () => {
  it("finds a product on its brand's domain, however the name is written", async () => {
    const name = uniqueName("Widget.js");
    const { brand, product } = await storedProduct({ name });
    const spaced = name.replace(".", " ");

    const match = await findProduct({
      hints: hints({ name: spaced, officialDomains: [`docs.${brand.domain}`] }),
    });

    expect(match?.product.id).toBe(product.id);
  });

  it("finds a product by an alias learners use", async () => {
    const alias = uniqueName("WX");

    const { brand, product } = await storedProduct({
      aliases: [alias],
      name: uniqueName("Widget"),
    });

    const match = await findProduct({
      hints: hints({ name: alias, officialDomains: [brand.domain ?? ""] }),
    });

    expect(match?.product.id).toBe(product.id);
  });

  it("finds a product by its own site's domain when the hints name only that site", async () => {
    const name = uniqueName("Framework");
    const site = `framework-${randomUUID()}.test`;
    const { product } = await storedProduct({ name, website: `https://${site}/` });

    const match = await findProduct({ hints: hints({ name, officialDomains: [`docs.${site}`] }) });

    expect(match?.product.id).toBe(product.id);
  });

  it("never takes a shared host's domain for a product on a repository or a tenant site there", async () => {
    const host = `code-${randomUUID()}.test`;
    const repository = uniqueName("Tool");
    const tenant = uniqueName("Blog");
    await storedProduct({ name: repository, website: `https://${host}/someone/tool` });
    await storedProduct({ name: tenant, website: `https://someone.${host}/` });

    for (const name of [repository, tenant]) {
      // oxlint-disable-next-line no-await-in-loop -- One lookup at a time keeps the failing one clear.
      const match = await findProduct({ hints: hints({ name, officialDomains: [host] }) });

      expect(match).toBeNull();
    }
  });

  it("never links a namesake whose brand's domain the hints don't name", async () => {
    const name = uniqueName("Connect");
    await storedProduct({ name });

    const match = await findProduct({
      hints: hints({ name, officialDomains: ["another-company.test"] }),
    });

    expect(match).toBeNull();
  });

  it("finds nothing when the hints fit two brands' products", async () => {
    const name = uniqueName("Connect");
    const first = await storedProduct({ name });
    const second = await storedProduct({ name });

    const match = await findProduct({
      hints: hints({
        name,
        officialDomains: [first.brand.domain ?? "", second.brand.domain ?? ""],
      }),
    });

    expect(match).toBeNull();
  });

  it("finds the release the learner names by its name or its version", async () => {
    const { brand, product } = await storedProduct({ name: uniqueName("Widget") });

    const [older] = await Promise.all([
      productReleaseFixture({
        name: `${product.name} 15`,
        normalizedName: toNameKey(`${product.name} 15`),
        productId: product.id,
        releasedAt: new Date("2025-10-21"),
        version: "15",
      }),
      productReleaseFixture({
        name: `${product.name} 16`,
        normalizedName: toNameKey(`${product.name} 16`),
        productId: product.id,
        releasedAt: new Date("2026-10-21"),
        version: "16",
      }),
    ]);

    const find = (release: string | null) =>
      findProduct({
        hints: hints({ name: product.name, officialDomains: [brand.domain ?? ""], release }),
        now: NOW,
      });

    const [byName, byVersion, byPrefixedVersion, byProductAndVersion, unnamed, unknown] =
      await Promise.all([
        find(`${product.name.toLowerCase()} 15`),
        find("15"),
        find("v15"),
        find(`${product.name}15`),
        find(null),
        find("14"),
      ]);

    expect(
      [byName, byVersion, byPrefixedVersion, byProductAndVersion].map(
        (entry) => entry?.namedRelease?.id,
      ),
    ).toStrictEqual([older.id, older.id, older.id, older.id]);

    expect(unnamed?.namedRelease).toBeNull();
    expect(unknown?.namedRelease).toBeNull();
  });

  it("counts a product as fresh only while its releases page was fetched this week and its releases were read from it", async () => {
    const { brand, product } = await storedProduct({ name: uniqueName("Widget") });
    const lookup = { name: product.name, officialDomains: [brand.domain ?? ""] };

    const withoutPage = await findProduct({ hints: hints(lookup), now: NOW });

    const [recent, old] = await Promise.all([
      sourceFixture({ contentHash: "hash-read", fetchedAt: new Date(NOW.getTime() - MS_PER_DAY) }),
      sourceFixture({
        contentHash: "hash-read",
        fetchedAt: new Date(NOW.getTime() - 8 * MS_PER_DAY),
      }),
    ]);

    const freshness = async (releasesSourceId: string, releasesHash: string | null) => {
      await found(
        prisma.orm.public.Product.where({ id: product.id }).updateAll({
          releasesHash,
          releasesSourceId,
        }),
      );

      const known = await findProduct({ hints: hints(lookup), now: NOW });
      return known?.isFresh;
    };

    expect(withoutPage?.isFresh).toBe(true);
    await expect(freshness(recent.id, "hash-read")).resolves.toBe(true);
    await expect(freshness(recent.id, "hash-before")).resolves.toBe(false);
    await expect(freshness(old.id, "hash-read")).resolves.toBe(false);
  });
});
