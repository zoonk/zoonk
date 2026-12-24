import "server-only";
import {
  type Organization,
  type Product,
  type ProductRelease,
  type TransactionClient,
  found,
  likePattern,
  listOf,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import {
  type LibraryProvenance,
  createOrFindByIdentity,
  toProvenanceData,
} from "../_utils/library-rows";
import { currentProduct, isManaged, lockBrandProducts } from "./brand-lock";
import { whereProductNamed } from "./named-product";
import { toNameKey } from "./product-keys";
import {
  type ReleaseRow,
  type ResearchedRelease,
  type StoredRelease,
  toReleaseRows,
  toStatedFields,
} from "./release-rows";

export class ClaimedBrandError extends Error {
  override name = "ClaimedBrandError";
}

type ResearchedBrand = { description: string; domain: string; name: string; website: string };

type ResearchedProduct = {
  aliases: readonly string[];
  description: string;
  docsSourceId: string | null;
  name: string;
  website: string;
  websiteSourceId: string | null;
};

type ReleasesReading = {
  provenance: LibraryProvenance;
  releases: readonly ResearchedRelease[];
  /** The hash of the releases page the releases were read from. */
  releasesHash: string | null;
  releasesSourceId: string | null;
};

export type ProductResearch = ReleasesReading & {
  brand: ResearchedBrand;
  product: ResearchedProduct;
};

type SavedReleases = {
  /** Releases this save stored for the first time. */
  newReleaseIds: string[];
  product: Product;
  releases: ProductRelease[];
};

async function pickOrganizationSlug(brand: ResearchedBrand): Promise<string> {
  const base = toSlug(brand.name) || toSlug(brand.domain);

  const taken = await prisma.orm.public.Organization.where((row) =>
    row.slug.like(likePattern.startsWith(base)),
  )
    .select("slug")
    .all();

  return pickAvailableSlug({ base, taken: taken.map((organization) => organization.slug) });
}

async function saveBrand(brand: ResearchedBrand): Promise<Organization> {
  const { row } = await createOrFindByIdentity({
    create: async () =>
      prisma.orm.public.Organization.create({
        description: brand.description,
        domain: brand.domain,
        kind: "brand",
        name: brand.name,
        slug: await pickOrganizationSlug(brand),
        website: brand.website,
      }),
    findExisting: () => prisma.orm.public.Organization.where({ domain: brand.domain }).first(),
  });

  return row;
}

function toAliasKeys({ aliases, nameKey }: { aliases: readonly string[]; nameKey: string }) {
  return [...new Set(aliases.map((alias) => toNameKey(alias)))].filter(
    (alias) => alias !== "" && alias !== nameKey,
  );
}

function pickSlug({ name, taken }: { name: string; taken: readonly string[] }): string {
  return pickAvailableSlug({ base: toSlug(name) || toNameKey(name), taken });
}

async function createProduct({
  normalizedName,
  organizationId,
  research,
  tx,
}: {
  normalizedName: string;
  organizationId: string;
  research: ProductResearch;
  tx: TransactionClient;
}): Promise<Product> {
  const { product } = research;
  const taken = await tx.orm.public.Product.where({ organizationId }).select("slug").all();

  return tx.orm.public.Product.create({
    ...toProvenanceData(research.provenance),
    aliases: toAliasKeys({ aliases: product.aliases, nameKey: normalizedName }),
    description: product.description,
    docsSourceId: product.docsSourceId,
    name: product.name,
    normalizedName,
    organizationId,
    slug: pickSlug({ name: product.name, taken: taken.map((row) => row.slug) }),
    website: product.website,
    websiteSourceId: product.websiteSourceId,
  });
}

/** A later reading adds aliases and fills in what the first left out; it never renames. */
async function saveProduct({
  organizationId,
  research,
  tx,
}: {
  organizationId: string;
  research: ProductResearch;
  tx: TransactionClient;
}): Promise<Product> {
  const normalizedName = toNameKey(research.product.name);

  const existing = await tx.orm.public.Product.where({ normalizedName, organizationId }).first();

  if (!existing) {
    return createProduct({ normalizedName, organizationId, research, tx });
  }

  const aliases = toAliasKeys({ aliases: research.product.aliases, nameKey: normalizedName });

  return found(
    tx.orm.public.Product.where({ id: existing.id }).updateAll({
      aliases: [...new Set([...listOf(existing.aliases), ...aliases])],
      docsSourceId: existing.docsSourceId ?? research.product.docsSourceId,
      websiteSourceId: existing.websiteSourceId ?? research.product.websiteSourceId,
    }),
  );
}

function assignSlugs({
  releases,
  taken,
}: {
  releases: readonly ReleaseRow[];
  taken: readonly string[];
}): (ReleaseRow & { slug: string })[] {
  const used = new Set(taken);

  return releases.map((release) => {
    const slug = pickSlug({ name: release.name, taken: [...used] });
    used.add(slug);
    return { ...release, slug };
  });
}

async function updateStatedReleases({
  known,
  productId,
  releases,
  tx,
}: {
  known: ReadonlyMap<string, StoredRelease>;
  productId: string;
  releases: readonly ReleaseRow[];
  tx: TransactionClient;
}): Promise<void> {
  for (const release of releases) {
    const stored = known.get(release.normalizedName);

    if (stored) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction uses one Postgres connection.
      await tx.orm.public.ProductRelease.where({
        normalizedName: release.normalizedName,
        productId,
      }).updateAndCount(toStatedFields({ release, stored }));
    }
  }
}

async function saveReleases({
  productId,
  reading,
  tx,
}: {
  productId: string;
  reading: ReleasesReading;
  tx: TransactionClient;
}): Promise<string[]> {
  const releases = toReleaseRows(reading.releases);

  const existing = await tx.orm.public.ProductRelease.where({ productId })
    .select("normalizedName", "releasedAt", "releasedMonthOnly", "slug")
    .all();

  const known = new Map(existing.map((release) => [release.normalizedName, release]));

  const fresh = assignSlugs({
    releases: releases.filter((release) => !known.has(release.normalizedName)),
    taken: existing.map((release) => release.slug),
  });

  await updateStatedReleases({ known, productId, releases, tx });

  const created = await tx.orm.public.ProductRelease.select("id").createAll(
    fresh.map((release) => ({
      ...toProvenanceData(reading.provenance),
      name: release.name,
      normalizedName: release.normalizedName,
      productId,
      releasedAt: release.releasedAt,
      releasedMonthOnly: release.releasedMonthOnly,
      slug: release.slug,
      sourceId: release.sourceId,
      supportEndsAt: release.supportEndsAt,
      version: release.version,
    })),
  );

  return created.map((release) => release.id);
}

/** A product keeps the first releases page it was given; the hash moves only with that page. */
async function saveReleasesPage({
  productId,
  reading,
  tx,
}: {
  productId: string;
  reading: ReleasesReading;
  tx: TransactionClient;
}): Promise<void> {
  const { releasesHash, releasesSourceId } = reading;

  if (!releasesSourceId) {
    return;
  }

  await tx.orm.public.Product.where({ id: productId, releasesSourceId: null }).updateAndCount({
    releasesSourceId,
  });

  if (releasesHash) {
    await tx.orm.public.Product.where({ id: productId, releasesSourceId }).updateAndCount({
      releasesHash,
    });
  }
}

/** The product before its releases, the order a content fix's approval locks them in. */
async function finishReleases({
  productId,
  reading,
  tx,
}: {
  productId: string;
  reading: ReleasesReading;
  tx: TransactionClient;
}): Promise<SavedReleases> {
  await queryRows(
    sql`SELECT id FROM products WHERE id = ${productId}::uuid FOR NO KEY UPDATE`,
    {},
    tx,
  );

  const newReleaseIds = await saveReleases({ productId, reading, tx });
  await saveReleasesPage({ productId, reading, tx });

  const product = await tx.orm.public.Product.where({ id: productId }).firstOrThrow();

  const releases = await tx.orm.public.ProductRelease.where({ productId })
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
    .all();

  return { newReleaseIds, product, releases };
}

/**
 * Internal workflow bridge for research. The brand is found by its domain; the product, its
 * releases and its pages commit together under the brand's lock, so concurrent saves converge on the
 * same rows and a lookup never sees a product whose save failed partway. The first save's names and
 * descriptions stay.
 */
export async function saveProductResearch(
  research: ProductResearch,
): Promise<SavedReleases & { organization: Organization }> {
  const organization = await saveBrand(research.brand);

  const saved = await prisma.transaction(async (tx) => {
    await lockBrandProducts(tx, organization.id);

    if (await isManaged(tx, organization.id)) {
      const product = await tx.orm.public.Product.where(
        whereProductNamed(toNameKey(research.product.name)),
      )
        .where({ archivedAt: null, organizationId: organization.id })
        .first();

      if (!product) {
        throw new ClaimedBrandError("This company manages its own products");
      }

      return currentProduct(tx, product.id);
    }

    const product = await saveProduct({ organizationId: organization.id, research, tx });
    return finishReleases({ productId: product.id, reading: research, tx });
  });

  return { ...saved, organization };
}

/** Internal workflow bridge for a known product's releases page, read again after it changed. */
export async function saveProductReleases({
  productId,
  reading,
}: {
  productId: string;
  reading: ReleasesReading;
}): Promise<SavedReleases> {
  const { organizationId } = await prisma.orm.public.Product.where({ id: productId })
    .select("organizationId")
    .firstOrThrow();

  return prisma.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const { archivedAt } = await tx.orm.public.Product.where({ id: productId }).firstOrThrow();

    // A company edits its products, never which releases came out, so those are still read for it.
    return archivedAt ? currentProduct(tx, productId) : finishReleases({ productId, reading, tx });
  });
}
