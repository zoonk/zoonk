import { type MarketingSlug, isFeatureSlug, isSolutionSlug } from "./marketing-pages";

type MarketingPlace = { current?: MarketingSlug; section?: "features" | "pricing" | "solutions" };

/** Which header word a public page marks, and which menu row, read from its unprefixed path. */
export function getMarketingPlace(pathname?: string): MarketingPlace {
  if (pathname === "/pricing") {
    return { section: "pricing" };
  }

  const [, section, slug = ""] = pathname?.split("/") ?? [];

  if (section === "solutions") {
    return { current: isSolutionSlug(slug) ? slug : undefined, section };
  }

  if (section === "features") {
    return { current: isFeatureSlug(slug) ? slug : undefined, section };
  }

  return {};
}
