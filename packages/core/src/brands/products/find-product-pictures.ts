import "server-only";
import { type Product, db, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { type PageTags, readPageTags } from "../../library/products/page-tags";
import { toNameKey } from "../../library/products/product-keys";
import { copyProductPicture } from "../../library/products/product-media";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { isSamePage } from "../../library/products/site-addresses";
import { decodePage } from "../../library/sources/decode-page";
import { fetchDocument } from "../../library/sources/fetch-document";
import { listChanged } from "../academy/team-courses";
import { sitePageTags } from "../sites/get-site";
import { PRODUCT_ORDER } from "./product-order";

const PAGE_BYTES = 2_000_000;
const DEADLINE_MS = 10_000;
const MAX_PRODUCTS = 6;

type Named = Pick<Product, "id" | "name">;

/** Null for a page that doesn't answer or sends its visitors to someone else's website. */
async function readTags(url: string): Promise<{ tags: PageTags; url: string } | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A product whose page doesn't answer shows its name alone.
  const { data: page } = await safeAsync(() =>
    fetchDocument(url, { deadlineMs: DEADLINE_MS, maxBytes: PAGE_BYTES }),
  );

  if (
    !page?.contentType.includes("html") ||
    toRegistrableDomain(page.url) !== toRegistrableDomain(url)
  ) {
    return null;
  }

  const html = decodePage({ bytes: page.bytes, charset: page.charset, isHtml: true });
  return { tags: readPageTags({ html, url: page.url }), url: page.url };
}

/**
 * The page a home page's own link names after the product, the link that says least else first.
 *
 * @internal Its test names links no page of ours has.
 */
export function findProductPage({
  home,
  links,
  name,
}: {
  home: string;
  links: PageTags["namedLinks"];
  name: string;
}): string | null {
  const key = toNameKey(name);

  const [link] = links
    .filter(
      ({ name: said, url }) =>
        key !== "" &&
        toNameKey(said).includes(key) &&
        toRegistrableDomain(url) === toRegistrableDomain(home) &&
        !isSamePage(url, home),
    )
    .toSorted((one, other) => one.name.length - other.name.length);

  return link?.url ?? null;
}

/** The picture each product's own page shares, never one the whole site shares. */
async function listPictures({
  products,
  website,
}: {
  products: readonly Named[];
  website: string;
}) {
  const home = await readTags(website);

  if (!home) {
    return [];
  }

  const found = await Promise.all(
    products.map(async ({ id, name }) => {
      const url = findProductPage({ home: home.url, links: home.tags.namedLinks, name });
      const page = url && (await readTags(url));
      return page ? { id, imageUrl: page.tags.imageUrl } : null;
    }),
  );

  const pictures = found.flatMap((picture) =>
    picture?.imageUrl && picture.imageUrl !== home.tags.imageUrl
      ? [{ id: picture.id, imageUrl: picture.imageUrl }]
      : [],
  );

  return pictures.filter(
    ({ id, imageUrl }) => !pictures.some((other) => other.id !== id && other.imageUrl === imageUrl),
  );
}

/**
 * Internal workflow bridge. Gives each product the picture its company's website shows it with. One
 * that has a picture keeps it, and one the website shows none of has its name alone.
 */
export async function findProductPictures(organizationId: string): Promise<void> {
  const company = await db.query.organizations.findFirst({
    columns: { domain: true, website: true },
    where: { domain: { isNotNull: true }, id: organizationId },
    with: {
      products: {
        columns: { id: true, name: true },
        limit: MAX_PRODUCTS,
        orderBy: PRODUCT_ORDER,
        where: { archivedAt: { isNull: true }, imageUrl: { isNull: true } },
      },
    },
  });

  if (!company) {
    return;
  }

  const { domain, website } = company;
  // One the team took its picture off stays without it.
  const changed = await listChanged(db, organizationId);
  const products = company.products.filter(({ id }) => !changed.includes(id));

  if (products.length === 0) {
    return;
  }

  const pictures = await listPictures({ products, website: website ?? `https://${domain}/` });

  await Promise.all(
    pictures.map(async ({ id, imageUrl }) => {
      const { data: copied, error } = await safeAsync(() =>
        copyProductPicture({ productId: id, url: imageUrl }),
      );

      if (error) {
        reportFailure("A product's picture wasn't copied from its company's website", { error });
        return;
      }

      await db
        .update(tables.products)
        .set({ imageUrl: copied })
        .where(matching.products({ id, imageUrl: { isNull: true } }));
    }),
  );

  revalidateCourseContent(sitePageTags(organizationId));
}
