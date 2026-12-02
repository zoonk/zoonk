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

/** Grouped by when a learner meets them, as the menu, the index and the footer show them. */
export const FEATURE_GROUPS = [
  {
    id: "everyDay",
    slugs: ["study-plan", "short-lessons", "skip-what-you-know", "study-reminders"],
  },
  {
    id: "soItSticks",
    slugs: ["mistake-review", "spaced-review", "personal-tutor", "mind-maps", "your-own-material"],
  },
  {
    id: "beforeTheRealThing",
    slugs: [
      "mock-exams",
      "conversation-practice",
      "writing-feedback",
      "challenges",
      "certificates",
    ],
  },
] as const;

export type FeatureGroupId = (typeof FEATURE_GROUPS)[number]["id"];

export type FeatureSlug = (typeof FEATURE_GROUPS)[number]["slugs"][number];

export const FEATURE_SLUGS: readonly FeatureSlug[] = FEATURE_GROUPS.flatMap((group) => group.slugs);

export type MarketingSlug = FeatureSlug | SolutionSlug;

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

/** Every Solutions and Features address, index pages first, for the sitemap. */
export const MARKETING_PATHS: readonly string[] = [
  "/solutions",
  ...SOLUTION_SLUGS.map((slug) => getSolutionHref(slug)),
  "/features",
  ...FEATURE_SLUGS.map((slug) => getFeatureHref(slug)),
];
