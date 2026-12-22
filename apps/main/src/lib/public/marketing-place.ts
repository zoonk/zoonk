import { type MarketingSlug, isFeatureSlug, isSolutionSlug } from "./marketing-pages";

type MarketingPlace = {
  current?: MarketingSlug;
  section?: "brands" | "courses" | "features" | "pricing" | "solutions";
};

export function getMarketingPlace(pathname?: string): MarketingPlace {
  if (pathname === "/pricing") {
    return { section: "pricing" };
  }

  if (pathname === "/brands" || /^\/b\/[^/]+$/u.test(pathname ?? "")) {
    return { section: "brands" };
  }

  if (pathname?.startsWith("/courses") || pathname?.startsWith("/b/")) {
    return { section: "courses" };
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
