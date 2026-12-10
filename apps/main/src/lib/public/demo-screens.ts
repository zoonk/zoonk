import { type FeatureSlug, type MarketingSlug, type SolutionSlug } from "./marketing-pages";

/**
 * Every real product screen the public pages show, each served at `/[lang]/demo/[screen]` with
 * example data and nothing saved: a live demo opens it, and `marketing:stills` captures it.
 * `origin` is the page its ✕ goes back to.
 */
export const DEMO_SCREENS = {
  "exam-question": { live: true, origin: "exam-prep" },
  mistake: { live: false, origin: "mistake-review" },
  "mock-result": { live: false, origin: "mock-exams" },
  "plan-career-change": { live: false, origin: "career-change" },
  "plan-exam-0": { live: false, origin: "exam-prep" },
  "plan-exam-1": { live: false, origin: "exam-prep" },
  "plan-exam-2": { live: false, origin: "exam-prep" },
  "plan-grow-your-business": { live: false, origin: "grow-your-business" },
  "plan-language-learning": { live: false, origin: "language-learning" },
  "plan-learn-anything": { live: false, origin: "learn-anything" },
  "plan-school-and-college": { live: false, origin: "school-and-college" },
} as const satisfies Record<string, { live: boolean; origin: MarketingSlug }>;

export type DemoScreen = keyof typeof DEMO_SCREENS;

export function isDemoScreen(value: string): value is DemoScreen {
  return Object.hasOwn(DEMO_SCREENS, value);
}

export const DEMO_SCREEN_IDS: readonly DemoScreen[] = Object.keys(DEMO_SCREENS).filter((screen) =>
  isDemoScreen(screen),
);

export function getDemoHref(screen: DemoScreen) {
  return `/demo/${screen}` as const;
}

/** The plan a solution's card and hero show: that goal's next lessons. */
export const SOLUTION_PLAN_SCREENS: Readonly<Record<SolutionSlug, DemoScreen>> = {
  "career-change": "plan-career-change",
  "exam-prep": "plan-exam-0",
  "grow-your-business": "plan-grow-your-business",
  "language-learning": "plan-language-learning",
  "learn-anything": "plan-learn-anything",
  "school-and-college": "plan-school-and-college",
};

/** The screen a feature's card shows, where one is captured; the rest show their mark until then. */
export const FEATURE_CARD_SCREENS: Partial<Readonly<Record<FeatureSlug, string>>> = {
  "mind-maps": "mind-map",
  "mistake-review": "mistake",
  "mock-exams": "mock-result",
  "short-lessons": "exam-question",
  "study-plan": "plan-exam-0",
};
