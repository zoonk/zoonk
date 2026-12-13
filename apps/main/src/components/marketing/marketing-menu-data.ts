import { getExampleGoals } from "@/lib/public/examples/example-goals";
import {
  FEATURE_GROUPS,
  type FeatureSlug,
  type MarketingSlug,
  SOLUTION_SLUGS,
  TOOL_SLUGS,
  getFeatureHref,
  getSolutionHref,
  isToolPage,
} from "@/lib/public/marketing-pages";
import {
  getFeatureGroupNames,
  getFeatureNames,
  getSolutionNames,
  getToolGroupName,
  getToolNames,
} from "./marketing-names";

export type MarketingSection = "features" | "pricing" | "solutions";

/** A group of feature rows: Tools first, then Plan, Learn and Practice, as the index orders them. */
export type MenuGroup = {
  id: string;
  rows: { current: boolean; href: ReturnType<typeof getFeatureHref>; line: string; name: string }[];
  title: string;
};

/** The Features menu's four groups, which the laptop panel, the phone sheet and the footer draw. */
export async function getMenuGroups(current?: MarketingSlug): Promise<MenuGroup[]> {
  const [features, groups, toolGroup, tools] = await Promise.all([
    getFeatureNames(),
    getFeatureGroupNames(),
    getToolGroupName(),
    getToolNames(),
  ]);

  return [
    {
      id: "tools",
      rows: TOOL_SLUGS.map((slug) => ({
        current: current === slug && isToolPage(slug),
        href: getFeatureHref(slug),
        line: tools[slug].line,
        name: tools[slug].name,
      })),
      title: toolGroup,
    },
    ...FEATURE_GROUPS.map((group) => ({
      id: group.id,
      rows: group.slugs.map((slug: FeatureSlug) => ({
        current: current === slug && !isToolPage(slug),
        href: getFeatureHref(slug),
        line: features[slug].short ?? features[slug].line,
        name: features[slug].name,
      })),
      title: groups[group.id],
    })),
  ];
}

/** The six solutions, each with the example goal its page starts from. */
export async function getMenuSolutions(current?: MarketingSlug) {
  const [names, goals] = await Promise.all([getSolutionNames(), getExampleGoals()]);

  return SOLUTION_SLUGS.map((slug) => ({
    current: current === slug,
    goal: goals[slug],
    href: getSolutionHref(slug),
    name: names[slug].name,
    slug,
  }));
}
