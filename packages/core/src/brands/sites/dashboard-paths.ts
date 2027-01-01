/** Where a company's team works, on its zoonk.app site. */
export const DASHBOARD_PATHS = {
  aiTools: "/dashboard/settings/ai-tools",
  billing: "/dashboard/settings/billing",
  changes: "/dashboard/changes",
  domain: "/dashboard/settings/domain",
  home: "/dashboard",
  jobs: "/dashboard/jobs",
  languages: "/dashboard/settings/languages",
  newLesson: "/dashboard/lessons/new",
  page: "/dashboard/settings/page",
  people: "/dashboard/people",
  /** What their AI asked them for, by the id of what it asked. */
  pictures: "/dashboard/pictures",
  team: "/dashboard/settings/team",
} as const;

/** The academy as anyone sees it. Its address opens Learn instead for whoever has a plan there. */
export const ACADEMY_PATH = "/start";

/** Where a team goes on with a page that isn't live yet, outside the dashboard. */
export const SETUP_PATH = "/setup";
/** Where an owner shows it to everyone. */
export const GO_LIVE_PATH = "/setup/live";

/** On Billing's address when Stripe sends back whoever just paid. It's only a claim. */
export const CHECKOUT_PARAM = "checkout";
