import { type BrandSite } from "@zoonk/db";

/** Where a company's page is between its claim and going live. */
const BEFORE_LIVE: BrandSite["state"][] = ["found", "draft"];

/** Its company runs it and hasn't gone live, so only its team knows it's there. */
export function isPrivateSite({
  claimed,
  state,
}: {
  claimed: boolean;
  state: BrandSite["state"];
}): boolean {
  return claimed && BEFORE_LIVE.includes(state);
}

/** The same as a condition on `BrandSite`, for a read that also finds pages nobody claimed. */
export const NOT_PRIVATE = { NOT: { claimedAt: { not: null }, state: { in: BEFORE_LIVE } } };
