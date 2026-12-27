import {
  type MarketingSlug,
  type SolutionsMenuPage,
  isFeatureSlug,
  isSolutionSlug,
} from "./marketing-pages";

export type MarketingPlace = {
  current?: MarketingSlug | SolutionsMenuPage;
  section?: "download" | "features" | "pricing" | "solutions";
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
    return { section: "download" };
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
