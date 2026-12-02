import { type MarketingSlug, isFeatureSlug, isSolutionSlug } from "./marketing-pages";

type MarketingPlace = { current?: MarketingSlug; section?: "features" | "pricing" | "solutions" };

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
