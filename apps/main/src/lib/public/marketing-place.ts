import {
  type MarketingSlug,
  type SolutionsMenuPage,
  isFeatureSlug,
  isSolutionSlug,
} from "./marketing-pages";

/** Where a public page sits in the site's menus: the header's word, and the row or chip under it. */
export type MarketingPlace = {
  current?: MarketingSlug | SolutionsMenuPage;
  section?: "features" | "pricing" | "solutions";
};

export function getMarketingPlace(pathname?: string): MarketingPlace {
  if (pathname === "/pricing") {
    return { section: "pricing" };
  }

  if (pathname === "/brands" || /^\/b\/[^/]+$/u.test(pathname ?? "")) {
    return { current: "brands", section: "solutions" };
  }

  if (pathname?.startsWith("/courses") || pathname?.startsWith("/b/")) {
    return { current: "courses", section: "solutions" };
  }

  if (pathname === "/download") {
    return { current: "download", section: "solutions" };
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
