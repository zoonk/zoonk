import { getExampleGoals } from "@/lib/public/examples/example-goals";
import {
  FEATURE_GROUPS,
  type FeatureSlug,
  SOLUTION_SLUGS,
  TOOL_SLUGS,
  getFeatureHref,
  getSolutionHref,
  isToolPage,
} from "@/lib/public/marketing-pages";
import { type MarketingPlace } from "@/lib/public/marketing-place";
import { FEATURE_LOOKS, SOLUTION_LOOKS } from "@/lib/public/tones";
import { getExtracted } from "next-intl/server";
import {
  getFeatureGroupNames,
  getFeatureNames,
  getSolutionNames,
  getToolGroupName,
  getToolNames,
} from "./marketing-names";

/** A page in the menus: its name, its line, and the color and picture its poster has. */
export type MenuItem = {
  current: boolean;
  href: ReturnType<typeof getFeatureHref> | ReturnType<typeof getSolutionHref>;
  line: string;
  look: (typeof FEATURE_LOOKS)[FeatureSlug];
  name: string;
};

/** A group of features: Plan, Learn and Practice, as the index orders them. */
export type MenuGroup = { id: string; rows: MenuItem[]; title: string };

/** The tools a visitor can use right away, by their tool names. */
export async function getMenuTools(current?: MarketingPlace["current"]): Promise<MenuGroup> {
  const [title, tools] = await Promise.all([getToolGroupName(), getToolNames()]);

  return {
    id: "tools",
    rows: TOOL_SLUGS.map((slug) => ({
      current: current === slug && isToolPage(slug),
      href: getFeatureHref(slug),
      line: tools[slug].line,
      look: FEATURE_LOOKS[slug],
      name: tools[slug].name,
    })),
    title,
  };
}

/** The features' three groups, which the laptop panel, the phone sheet and the footer draw. */
export async function getMenuGroups(current?: MarketingPlace["current"]): Promise<MenuGroup[]> {
  const [features, groups] = await Promise.all([getFeatureNames(), getFeatureGroupNames()]);

  return FEATURE_GROUPS.map((group) => ({
    id: group.id,
    rows: group.slugs.map((slug: FeatureSlug) => ({
      current: current === slug && !isToolPage(slug),
      href: getFeatureHref(slug),
      line: features[slug].short ?? features[slug].line,
      look: FEATURE_LOOKS[slug],
      name: features[slug].name,
    })),
    title: groups[group.id],
  }));
}

/** The six solutions, each with the example goal its page starts from. */
export async function getMenuSolutions(current?: MarketingPlace["current"]): Promise<MenuItem[]> {
  const [names, goals] = await Promise.all([getSolutionNames(), getExampleGoals()]);

  return SOLUTION_SLUGS.map((slug) => ({
    current: current === slug,
    href: getSolutionHref(slug),
    line: goals[slug],
    look: SOLUTION_LOOKS[slug],
    name: names[slug].name,
  }));
}

/** What the Solutions menu lists under its solutions: the catalog, the companies and the apps. */
export async function getSolutionsMenuPages(current?: MarketingPlace["current"]) {
  const t = await getExtracted("marketing");

  return [
    { current: current === "courses", href: "/courses", name: t("Courses") },
    { current: current === "brands", href: "/brands", name: t("Brands") },
    {
      current: current === "download",
      href: "/download",
      name: t({
        description: "In the site's menu: opens the page to download the iPhone and Android apps.",
        message: "Download",
      }),
    },
  ] as const;
}
