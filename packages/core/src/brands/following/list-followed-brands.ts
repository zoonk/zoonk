import "server-only";
import { db } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { cacheTag } from "next/cache";
import { getFollowedBrandsCacheTag } from "../../cache/tags";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { getSession } from "../../users/get-session";
import {
  type BrandNews,
  type FollowableBrand,
  type FollowedBrand,
  type FollowedProduct,
} from "../directory/contract";
import { type PublicBrand, listBrands, readBrandsOf, toSummary } from "../directory/list-brands";
import { LIVE_FOLLOW } from "./_utils/follows-of";
import { findNewestNews } from "./_utils/newest-news";

export type FollowedBrands =
  | {
      following: FollowedBrand[];
      more: FollowableBrand[];
      products: FollowedProduct[];
      status: "ready";
    }
  | { status: "unauthorized" };

type Tie = { followedAt: Date; seenAt: Date | null };

function withNews<Row extends { id: string }>({
  news,
  rows,
  ties,
}: {
  news: ReadonlyMap<string, BrandNews>;
  rows: readonly Row[];
  ties: ReadonlyMap<string, Tie>;
}): (Row & { isNew: boolean; news: BrandNews | null })[] {
  return rows
    .map((row) => {
      const tie = ties.get(row.id);
      const newest = news.get(row.id) ?? null;
      const since = Math.max(tie?.followedAt.getTime() ?? 0, tie?.seenAt?.getTime() ?? 0);

      return {
        ...row,
        isNew: newest !== null && Date.parse(newest.publishedAt) > since,
        news: newest,
      };
    })
    .toSorted((one, other) =>
      (other.news?.publishedAt ?? "").localeCompare(one.news?.publishedAt ?? ""),
    );
}

const toRow = ({
  hasCourses: _hasCourses,
  isListed: _isListed,
  products: _products,
  ...brand
}: PublicBrand) => brand;

/**
 * The brands and products someone follows, the newest news first, then the other brands they could
 * follow. A follow stays here for as long as the brand has a page.
 */
export async function listFollowedBrands({
  language,
}: {
  language: string;
}): Promise<FollowedBrands> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const { id: userId, isAnonymous } = session.user;
  cacheTag(getFollowedBrandsCacheTag(userId));

  const [follows, people, brands, now] = await Promise.all([
    db.query.follows.findMany({ where: { ...LIVE_FOLLOW, userId } }),
    db.query.brandPeople.findMany({
      columns: { consentedAt: true, followAgreedAt: true, organizationId: true },
      where: { userId },
    }),
    listBrands({ language }),
    getRequestInstant(),
  ]);

  const agreed = new Set(
    people.flatMap(({ consentedAt, followAgreedAt, organizationId }) =>
      consentedAt || followAgreedAt ? [organizationId] : [],
    ),
  );

  const ties = new Map(
    follows.flatMap(({ organizationId, productId, ...tie }): [string, Tie][] => {
      const id = organizationId ?? productId;
      return id ? [[id, tie]] : [];
    }),
  );

  const own = await readBrandsOf({
    brandIds: follows.flatMap(({ organizationId }) => organizationId ?? []),
    language,
    productIds: follows.flatMap(({ productId }) => productId ?? []),
  });

  const followed = own.filter(({ id }) => ties.has(id));

  const products = own.flatMap((brand) =>
    brand.products
      .filter(({ id }) => ties.has(id))
      .map((product) => ({ ...product, brand: toSummary(brand) })),
  );

  const asked = { language, now };

  const [news, productNews] = await Promise.all([
    findNewestNews({ ...asked, ids: followed.map(({ id }) => id), of: "organizationId" }),
    findNewestNews({ ...asked, ids: products.map(({ id }) => id), of: "productId" }),
  ]);

  return {
    following: withNews({ news, rows: followed.map((brand) => toRow(brand)), ties }),
    more: brands
      .filter(({ id }) => !ties.has(id))
      .map((brand) => ({
        ...toRow(brand),
        needsAgreement: brand.isVerified && !isAnonymous && !agreed.has(brand.id),
      })),
    products: withNews({ news: productNews, rows: products, ties }),
    status: "ready",
  };
}

/** The one new thing Learn shows: the newest from a followed brand, for a week or until it's opened. */
export async function getTodayBrandNews({
  language,
}: {
  language: string;
}): Promise<FollowedBrand | null> {
  "use cache: private";

  const [followed, now] = await Promise.all([
    listFollowedBrands({ language }),
    getRequestInstant(),
  ]);

  if (followed.status !== "ready") {
    return null;
  }

  return (
    followed.following.find(
      ({ isNew, news }) =>
        isNew && news && now.getTime() - Date.parse(news.publishedAt) < MS_PER_WEEK,
    ) ?? null
  );
}
