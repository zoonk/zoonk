import "server-only";
import { asc, db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type TeamPage, readTeamPage } from "../_utils/team-page";
import { type TeamTopic, listTeamTopics } from "../academy/team-topics";

type Place = Pick<TeamPage, "language" | "languages" | "pageId">;

export type TeamProducts = Place & {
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

  const reader = await getBrandReader(company);

  if (reader.status !== "ready") {
    return reader;
  }

  const { organizationId } = reader;
  cacheTag(siteTag(organizationId));
  const { language, languages, pageId, products } = await readTeamPage({ asked, organizationId });

  const words = await db.query.productWords.findMany({
    columns: { line: true, productId: true },
    where: { language, productId: { in: products.map(({ id }) => id) } },
  });

  const lines = new Map(words.map(({ line, productId }) => [productId, line]));

  return {
    language,
    languages,
    pageId,
    products: products.map((product) => ({ ...product, line: lines.get(product.id) ?? null })),
    status: "ready",
  };
}

type ProductWords = { about: string | null; line: string };
type UseWords = { line: string | null; title: string };

const toSaid = (row: ProductWords | undefined): ProductWords | null =>
  row ? { about: row.about, line: row.line } : null;

const toWords = (row: UseWords | undefined): UseWords | null =>
  row ? { line: row.line, title: row.title } : null;

export type TeamProductUse = {
  /** What another of the page's languages says, until it's written in this one. */
  elsewhere: UseWords | null;
  id: string;
  topicId: string | null;
  words: UseWords | null;
};

export type TeamProduct = Place & {
  product: {
    /** What its page says in another of its languages, until it's written in this one. */
    elsewhere: ProductWords | null;
    id: string;
    imageUrl: string | null;
    name: string;
    slug: string;
    /** What its page says of it in this language, or null until it's written. */
    words: ProductWords | null;
  };
  topics: TeamTopic[];
  /** What people do with it, in its page's order. */
  uses: TeamProductUse[];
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

  const reader = await getBrandReader(company);

  if (reader.status !== "ready") {
    return reader;
  }

  const { organizationId } = reader;
  cacheTag(siteTag(organizationId));

  const [{ language, languages, pageId }, found] = await Promise.all([
    readTeamPage({ asked, organizationId }),
    isUuid(productId)
      ? db.query.products.findFirst({
          columns: { id: true, imageUrl: true, name: true, slug: true },
          where: { archivedAt: { isNull: true }, id: productId, organizationId },
          with: {
            uses: {
              orderBy: (row) => [asc(row.position), asc(row.id)],
              with: { words: { orderBy: { language: "asc" } } },
            },
            words: {
              columns: { about: true, language: true, line: true },
              orderBy: { language: "asc" },
            },
          },
        })
      : undefined,
  ]);

  if (!found) {
    return { status: "notFound" };
  }

  const { uses, words, ...product } = found;
  const said = words.find((row) => row.language === language);

  return {
    language,
    languages,
    pageId,
    product: { ...product, elsewhere: said ? null : toSaid(words[0]), words: toSaid(said) },
    status: "ready",
    topics: await listTeamTopics({ language, organizationId }),
    uses: uses.map(({ id, topicId, words: written }) => {
      const own = toWords(written.find((row) => row.language === language));
      return { elsewhere: own ? null : toWords(written[0]), id, topicId, words: own };
    }),
  };
}
