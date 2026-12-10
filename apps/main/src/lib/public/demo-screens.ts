import { type FeatureSlug, type MarketingSlug, type SolutionSlug } from "./marketing-pages";

/**
 * Every real product screen the public pages show, each served at `/[lang]/demo/[screen]` with
 * example data and nothing saved: a live demo opens it, and `marketing:stills` captures it.
 * `origin` is the page its ✕ goes back to.
 */
export const DEMO_SCREENS = {
  call: { live: false, origin: "conversation-practice" },
  "call-feedback": { live: false, origin: "conversation-practice" },
  "call-speaking-task": { live: false, origin: "conversation-practice" },
  "certificate-course": { live: false, origin: "certificates" },
  "certificate-language": { live: false, origin: "certificates" },
  duel: { live: true, origin: "challenges" },
  "duel-won": { live: false, origin: "challenges" },
  "exam-question": { live: true, origin: "exam-prep" },
  "lesson-chart": { live: false, origin: "short-lessons" },
  "lesson-customers": { live: false, origin: "grow-your-business" },
  "lesson-dialogue": { live: false, origin: "language-learning" },
  "lesson-done": { live: false, origin: "short-lessons" },
  "lesson-light": { live: false, origin: "learn-anything" },
  "lesson-sql": { live: false, origin: "career-change" },
  "lesson-try": { live: true, origin: "short-lessons" },
  "lesson-worked": { live: false, origin: "short-lessons" },
  "level-result": { live: false, origin: "skip-what-you-know" },
  mistake: { live: false, origin: "mistake-review" },
  "mistake-try": { live: true, origin: "mistake-review" },
  "mock-result": { live: false, origin: "mock-exams" },
  "mock-review": { live: false, origin: "mock-exams" },
  notebook: { live: false, origin: "mistake-review" },
  "plan-career-change": { live: false, origin: "career-change" },
  "plan-career-change-1": { live: false, origin: "career-change" },
  "plan-career-change-2": { live: false, origin: "career-change" },
  "plan-exam-0": { live: false, origin: "exam-prep" },
  "plan-exam-1": { live: false, origin: "exam-prep" },
  "plan-exam-2": { live: false, origin: "exam-prep" },
  "plan-grow-your-business": { live: false, origin: "grow-your-business" },
  "plan-grow-your-business-1": { live: false, origin: "grow-your-business" },
  "plan-grow-your-business-2": { live: false, origin: "grow-your-business" },
  "plan-language-learning": { live: false, origin: "language-learning" },
  "plan-language-learning-1": { live: false, origin: "language-learning" },
  "plan-language-learning-2": { live: false, origin: "language-learning" },
  "plan-learn-anything": { live: false, origin: "learn-anything" },
  "plan-learn-anything-1": { live: false, origin: "learn-anything" },
  "plan-learn-anything-2": { live: false, origin: "learn-anything" },
  "plan-material": { live: false, origin: "your-own-material" },
  "plan-school-and-college": { live: false, origin: "school-and-college" },
  "plan-school-and-college-1": { live: false, origin: "school-and-college" },
  "plan-school-and-college-2": { live: false, origin: "school-and-college" },
  reminders: { live: false, origin: "study-reminders" },
  "review-question": { live: false, origin: "spaced-review" },
  "test-out": { live: false, origin: "skip-what-you-know" },
  "tutor-another": { live: false, origin: "personal-tutor" },
  "tutor-customers": { live: false, origin: "grow-your-business" },
  "tutor-memory": { live: false, origin: "personal-tutor" },
  "tutor-practice": { live: false, origin: "personal-tutor" },
  "tutor-why": { live: false, origin: "personal-tutor" },
  "understood-biology": { live: false, origin: "your-own-material" },
  "understood-marketing": { live: false, origin: "your-own-material" },
  "understood-notes": { live: false, origin: "your-own-material" },
  "writing-arguments": { live: false, origin: "writing-feedback" },
  "writing-language": { live: false, origin: "writing-feedback" },
  "writing-result": { live: false, origin: "writing-feedback" },
  "writing-structure": { live: false, origin: "writing-feedback" },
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

/** The screen each feature's card shows, as a near-square crop of the part that matters. */
export const FEATURE_CARD_SCREENS: Readonly<Record<FeatureSlug, string>> = {
  certificates: "certificate-course",
  challenges: "duel-won",
  "conversation-practice": "call",
  "mind-maps": "mind-map",
  "mistake-review": "notebook",
  "mock-exams": "mock-result",
  "personal-tutor": "tutor-why",
  "short-lessons": "exam-question",
  "skip-what-you-know": "level-result",
  "spaced-review": "review-question",
  "study-plan": "plan-exam-0",
  "study-reminders": "reminders",
  "writing-feedback": "writing-result",
  "your-own-material": "understood-biology",
};
