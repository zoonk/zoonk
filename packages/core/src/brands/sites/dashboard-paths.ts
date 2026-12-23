/** Where a company's team works, on its zoonk.app site. */
export const DASHBOARD_PATHS = {
  aiTools: "/dashboard/settings/ai-tools",
  billing: "/dashboard/settings/billing",
  changes: "/dashboard/changes",
  domain: "/dashboard/settings/domain",
  home: "/dashboard",
  jobs: "/dashboard/jobs",
  languages: "/dashboard/settings/languages",
  people: "/dashboard/people",
  team: "/dashboard/settings/team",
} as const;

/** On Billing's address when Stripe sends back whoever just paid. It's only a claim. */
export const CHECKOUT_PARAM = "checkout";
