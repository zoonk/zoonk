import { type LearnTab } from "@zoonk/learn/shell/learn-tabs";

/**
 * A tab is current on its own page and on the pages that lead back to it (all the stages, a subject,
 * a chapter, a unit and Brands, to Learn). A page the sidebar lists on its own (the notebook, mind
 * maps, the exam, speaking, statistics) marks its own row there.
 */
const TAB_BY_PATH: Record<string, LearnTab> = {
  buddy: "buddy",
  content: "learn",
  following: "learn",
  learn: "learn",
  plan: "learn",
  practice: "practice",
};

export function getActiveTab(pathname: string): LearnTab | null {
  const [, first = ""] = pathname.split("/");
  return TAB_BY_PATH[first] ?? null;
}

/** A phone has no sidebar to mark these pages' own rows, so the tab bar marks Practice, which lists them. */
const PHONE_TAB_BY_PATH: Record<string, LearnTab> = {
  ...TAB_BY_PATH,
  exam: "practice",
  lessons: "practice",
  "mind-maps": "practice",
  mistakes: "practice",
  mock: "practice",
  pronunciation: "practice",
  speaking: "practice",
};

export function getPhoneTab(pathname: string): LearnTab | null {
  const [, first = ""] = pathname.split("/");
  return PHONE_TAB_BY_PATH[first] ?? null;
}
