import { type MarketingSlug } from "./marketing-pages";

/**
 * Every real product screen the public pages show, each served at `/[lang]/demo/[screen]` with
 * example data and nothing saved, for `marketing:stills` to capture. Each names the page its ✕
 * goes back to.
 */
export const DEMO_SCREENS = {
  call: "conversation-practice",
  "call-feedback": "conversation-practice",
  "call-speaking-task": "conversation-practice",
  "certificate-course": "certificates",
  "certificate-language": "certificates",
  "certificate-physics": "learn-anything",
  duel: "challenges",
  "duel-won": "challenges",
  "exam-question": "exam-prep",
  "lesson-budget": "grow-your-business",
  "lesson-chart": "short-lessons",
  "lesson-customers": "grow-your-business",
  "lesson-dialogue": "language-learning",
  "lesson-done": "short-lessons",
  "lesson-light": "learn-anything",
  "lesson-map": "hands-on-practice",
  "lesson-piano": "hands-on-practice",
  "lesson-rods": "hands-on-practice",
  "lesson-sketch": "hands-on-practice",
  "lesson-speech": "hands-on-practice",
  "lesson-sql": "career-change",
  "lesson-try": "short-lessons",
  "lesson-worked": "short-lessons",
  "level-result": "skip-what-you-know",
  "mind-maps-page": "mind-maps",
  mistake: "mistake-review",
  "mock-result": "mock-exams",
  "mock-review": "mock-exams",
  "mock-review-school": "school-and-college",
  notebook: "mistake-review",
  "plan-call": "conversation-practice",
  "plan-career-change": "career-change",
  "plan-career-change-2": "career-change",
  "plan-essay": "writing-feedback",
  "plan-exam-0": "exam-prep",
  "plan-grow-your-business": "grow-your-business",
  "plan-language-learning": "language-learning",
  "plan-language-learning-1": "language-learning",
  "plan-learn-anything": "learn-anything",
  "plan-learn-anything-1": "learn-anything",
  "plan-learn-anything-2": "learn-anything",
  "plan-material": "your-own-material",
  "plan-mistakes": "mistake-review",
  "plan-mock": "mock-exams",
  "plan-path": "study-plan",
  "plan-school-and-college": "school-and-college",
  "plan-school-and-college-2": "school-and-college",
  "plan-trickster": "challenges",
  reminders: "study-reminders",
  "reminders-anything": "learn-anything",
  "reminders-language": "language-learning",
  "review-exam": "exam-prep",
  "review-maps": "mind-maps",
  "review-question": "spaced-review",
  "review-school": "school-and-college",
  "test-out": "skip-what-you-know",
  "tutor-another": "personal-tutor",
  "tutor-customers": "grow-your-business",
  "tutor-light": "learn-anything",
  "tutor-memory": "personal-tutor",
  "tutor-practice": "personal-tutor",
  "tutor-school": "school-and-college",
  "tutor-sql": "career-change",
  "tutor-way": "personal-tutor",
  "tutor-why": "personal-tutor",
  "understood-biology": "your-own-material",
  "understood-marketing": "your-own-material",
  "understood-notes": "your-own-material",
  "understood-school": "school-and-college",
  "writing-arguments": "writing-feedback",
  "writing-result": "writing-feedback",
  "writing-structure": "writing-feedback",
  "writing-target": "language-learning",
} as const satisfies Record<string, MarketingSlug>;

export type DemoScreen = keyof typeof DEMO_SCREENS;

export function isDemoScreen(value: string): value is DemoScreen {
  return Object.hasOwn(DEMO_SCREENS, value);
}

export const DEMO_SCREEN_IDS: readonly DemoScreen[] = Object.keys(DEMO_SCREENS).filter((screen) =>
  isDemoScreen(screen),
);
