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

  // A lesson nobody has asked for yet opens at `/start` plus its address.
  if (["/courses", "/b/", "/start/b/"].some((start) => pathname?.startsWith(start))) {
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
