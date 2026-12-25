import { type LearnTab } from "@zoonk/learn/shell/learn-navigation";

/**
 * A tab is current on its own page and on the pages that lead back to it (a subject, a chapter, a
 * unit and Brands, to the Plan). A page the sidebar lists on its own (the notebook, mind maps, the
 * exam, speaking, statistics) belongs to no tab, on a phone as in the sidebar, which marks that
 * page's own row.
 */
const TAB_BY_PATH: Record<string, LearnTab> = {
  buddy: "buddy",
  content: "journey",
  following: "journey",
  plan: "journey",
  today: "today",
};

export function getActiveTab(pathname: string): LearnTab | null {
  const [, first = ""] = pathname.split("/");
  return TAB_BY_PATH[first] ?? null;
}

/**
 * A phone has no sidebar to mark these pages' own rows, so the tab bar marks the Plan, whose
 * "More" opens them.
 */
const PHONE_TAB_BY_PATH: Record<string, LearnTab> = {
  ...TAB_BY_PATH,
  exam: "journey",
  "mind-maps": "journey",
  mock: "journey",
};

export function getPhoneTab(pathname: string): LearnTab | null {
  const [, first = ""] = pathname.split("/");
  return PHONE_TAB_BY_PATH[first] ?? null;
}
