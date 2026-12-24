import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { cacheTag } from "next/cache";
import { getFollowedBrandsCacheTag } from "../../cache/tags";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { getSession } from "../../users/get-session";
import { type FollowableBrand, type FollowedBrand } from "../directory/contract";
import { type PublicBrand, listPublicBrands } from "../directory/list-brands";
import { findNewestNews } from "./_utils/newest-news";

export type FollowedBrands =
  | { following: FollowedBrand[]; more: FollowableBrand[]; status: "ready" }
  | { status: "unauthorized" };

function toRow({ isListed: _isListed, ...brand }: PublicBrand) {
  return brand;
}

/**
 * The brands someone follows, the newest news first, then the others they could follow. A follow
 * stays here for as long as the brand has a page, whether or not the company subscribes.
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

  const [people, brands, now] = await Promise.all([
    prisma.orm.public.BrandPerson.where({ userId }).all(),
    listPublicBrands({ language }),
    getRequestInstant(),
  ]);

  const ties = new Map(people.map((person) => [person.organizationId, person]));
  const followed = brands.filter(({ id }) => ties.get(id)?.followedAt);

  const news = await findNewestNews({
    language,
    now,
    organizationIds: followed.map(({ id }) => id),
  });

  const following = followed.map((brand) => {
    const tie = ties.get(brand.id);
    const newest = news.get(brand.id) ?? null;
    const since = Math.max(tie?.followedAt?.getTime() ?? 0, tie?.newsSeenAt?.getTime() ?? 0);

    return {
      ...toRow(brand),
      isNew: newest !== null && Date.parse(newest.publishedAt) > since,
      news: newest,
    };
  });

  return {
    following: following.toSorted((one, other) =>
      (other.news?.publishedAt ?? "").localeCompare(one.news?.publishedAt ?? ""),
    ),
    more: brands
      .filter(({ id, isListed }) => isListed && !ties.get(id)?.followedAt)
      .map((brand) => ({
        ...toRow(brand),
        needsAgreement:
          brand.kind === "company" && !isAnonymous && !ties.get(brand.id)?.consentedAt,
      })),
    status: "ready",
  };
}

/** The one new thing Today shows: the newest from a followed brand, for a week or until it's opened. */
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
