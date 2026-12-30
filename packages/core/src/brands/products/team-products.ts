import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { type TeamPage, openTeamPage } from "../_utils/team-page";
import { LISTED_COURSE } from "../academy/listed-course";
import { listOwnWebsites } from "../websites/own-websites";

/**
 * Every name the company's products answer to, ones it removed included, since no two share one.
 * `gone` left with a website that isn't connected anymore, so only that website brings it back.
 */
export type ProductName = {
  id: string;
  imageUrl: string | null;
  keys: string[];
  name: string;
  state: "gone" | "listed" | "removed";
};

async function listProductNames(organizationId: string): Promise<ProductName[]> {
  const [products, { websites }] = await Promise.all([
    db.query.products.findMany({
      columns: {
        aliases: true,
        archivedAt: true,
        id: true,
        imageUrl: true,
        name: true,
        normalizedName: true,
        websiteDocumentId: true,
      },
      orderBy: { id: "asc" },
      where: { organizationId },
    }),
    listOwnWebsites(organizationId),
  ]);

  return products.map(({ aliases, archivedAt, normalizedName, websiteDocumentId, ...product }) => {
    const canReturn =
      websiteDocumentId === null || websites.some((website) => website.id === websiteDocumentId);

    const left = canReturn ? "removed" : "gone";
    const keys = [normalizedName, ...aliases];
    return { ...product, keys, state: archivedAt ? left : "listed" };
  });
}

type Place = Pick<TeamPage, "language" | "languages" | "pageId">;

export type TeamProducts = Place & {
  names: ProductName[];
  products: { id: string; imageUrl: string | null; line: string | null; name: string }[];
};

/** What the company offers, in its page's order, for its team to put in order. */
export async function listTeamProducts({
  language: asked,
  organizationId: company,
}: { language?: string; organizationId?: string } = {}): Promise<
  BrandRefusal | (TeamProducts & { status: "ready" })
> {
  "use cache: private";

  const opened = await openTeamPage({ asked, company });

  if (opened.status !== "ready") {
    return opened;
  }

  const { language, languages, pageId, products } = opened.page;

  const [names, words] = await Promise.all([
    listProductNames(opened.organizationId),
    db.query.productWords.findMany({
      columns: { line: true, productId: true },
      where: { language, productId: { in: products.map(({ id }) => id) } },
    }),
  ]);

  const lines = new Map(words.map(({ line, productId }) => [productId, line]));

  return {
    language,
    languages,
    names,
    pageId,
    products: products.map((product) => ({ ...product, line: lines.get(product.id) ?? null })),
    status: "ready",
  };
}

export type TeamProduct = Place & {
  /** How many courses on the page are about it, which leave with it. */
  courseCount: number;
  names: ProductName[];
  product: {
    /** What its page says in another of its languages, until it's written in this one. */
    elsewhere: string | null;
    id: string;
    imageUrl: string | null;
    /** The line under its name in this language, or null until it's written. */
    line: string | null;
    name: string;
    slug: string;
  };
};

/** One product's page as its team changes it, in one of the page's languages. */
export async function getTeamProduct({
  language: asked,
  organizationId: company,
  productId,
}: {
  language?: string;
  organizationId?: string;
  productId: string;
}): Promise<BrandRefusal | (TeamProduct & { status: "ready" })> {
  "use cache: private";

  const opened = await openTeamPage({ asked, company });

  if (opened.status !== "ready") {
    return opened;
  }

  const {
    organizationId,
    page: { language, languages, pageId },
  } = opened;

  const found = isUuid(productId)
    ? await db.query.products.findFirst({
        columns: { id: true, imageUrl: true, name: true, slug: true },
        where: { archivedAt: { isNull: true }, id: productId, organizationId },
        with: { words: { columns: { language: true, line: true }, orderBy: { language: "asc" } } },
      })
    : undefined;

  if (!found) {
    return { status: "notFound" };
  }

  const { words, ...product } = found;
  const line = words.find((row) => row.language === language)?.line ?? null;

  const [courseCount, names] = await Promise.all([
    db.$count(
      tables.academyCourses,
      matching.academyCourses({
        AND: [LISTED_COURSE, { originalId: { isNull: true }, productId: found.id }],
      }),
    ),
    listProductNames(organizationId),
  ]);

  return {
    courseCount,
    language,
    languages,
    names,
    pageId,
    product: { ...product, elsewhere: line ? null : (words[0]?.line ?? null), line },
    status: "ready",
  };
}
