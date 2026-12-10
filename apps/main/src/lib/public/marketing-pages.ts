/**
 * The one list of Solutions and Features pages: the header's menus, the footer, both index pages,
 * each page's sibling rows, the sitemap and `generateStaticParams` all read it, so adding or
 * cutting a page is one entry here and one page file.
 */
export const SOLUTION_SLUGS = [
  "exam-prep",
  "language-learning",
  "career-change",
  "grow-your-business",
  "school-and-college",
  "learn-anything",
] as const;

export type SolutionSlug = (typeof SOLUTION_SLUGS)[number];

/** Grouped by what they do for a learner, as the menu, the index and the footer show them. */
export const FEATURE_GROUPS = [
  {
    id: "plan",
    slugs: ["study-plan", "skip-what-you-know", "your-own-material", "study-reminders"],
  },
  {
    id: "learn",
    slugs: ["short-lessons", "personal-tutor", "mind-maps", "mistake-review", "spaced-review"],
  },
  {
    id: "practice",
    slugs: [
      "mock-exams",
      "conversation-practice",
      "writing-feedback",
      "challenges",
      "certificates",
    ],
  },
] as const;

/** Each group's two large cards on the index; the rest are compact. */
export const LARGE_FEATURES: ReadonlySet<FeatureSlug> = new Set<FeatureSlug>([
  "study-plan",
  "your-own-material",
  "short-lessons",
  "mind-maps",
  "mock-exams",
  "challenges",
]);

export type FeatureGroupId = (typeof FEATURE_GROUPS)[number]["id"];

export type FeatureSlug = (typeof FEATURE_GROUPS)[number]["slugs"][number];

export const FEATURE_SLUGS: readonly FeatureSlug[] = FEATURE_GROUPS.flatMap((group) => group.slugs);

export type MarketingSlug = FeatureSlug | SolutionSlug;

/**
 * Features a visitor can use on their page right away, without an account: the menus, the phone
 * sheet and the footer list them first, as "Free tools", by their tool names.
 */
export const TOOL_SLUGS = [
  "study-plan",
  "mind-maps",
  "short-lessons",
] as const satisfies readonly FeatureSlug[];

export type ToolSlug = (typeof TOOL_SLUGS)[number];

export function isToolSlug(value: string): value is ToolSlug {
  return TOOL_SLUGS.some((slug) => slug === value);
}

export function isSolutionSlug(value: string): value is SolutionSlug {
  return SOLUTION_SLUGS.some((slug) => slug === value);
}

export function isFeatureSlug(value: string): value is FeatureSlug {
  return FEATURE_SLUGS.some((slug) => slug === value);
}

export function getSolutionHref(slug: SolutionSlug) {
  return `/solutions/${slug}` as const;
}

export function getFeatureHref(slug: FeatureSlug) {
  return `/features/${slug}` as const;
}

export function getMarketingHref(slug: MarketingSlug) {
  return isSolutionSlug(slug) ? getSolutionHref(slug) : getFeatureHref(slug);
}

export const MARKETING_PATHS: readonly string[] = [
  "/solutions",
  ...SOLUTION_SLUGS.map((slug) => getSolutionHref(slug)),
  "/features",
  ...FEATURE_SLUGS.map((slug) => getFeatureHref(slug)),
];
