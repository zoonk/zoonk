import { type BrandSite, type Filter } from "@zoonk/db";

const LIVE: BrandSite["state"] = "ready";

/** Its company runs it and hasn't gone live, so only its team knows what's there. */
export function isPrivateSite({
  claimed,
  state,
}: {
  claimed: boolean;
  state: BrandSite["state"];
}): boolean {
  return claimed && state !== LIVE;
}

/** The same, as a condition on `BrandSite`. */
export const IS_PRIVATE = {
  claimedAt: { isNotNull: true },
  state: { ne: LIVE },
} satisfies Filter<"brandSites">;

/** The opposite, as a condition on `BrandSite` for a read that also finds pages nobody claimed. */
export const NOT_PRIVATE = {
  OR: [{ claimedAt: { isNull: true } }, { state: LIVE }],
} satisfies Filter<"brandSites">;
