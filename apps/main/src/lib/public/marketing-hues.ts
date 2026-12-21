import { type FeatureSlug } from "./marketing-pages";

/**
 * The hue a feature's mark takes on its share card, only from the app's own roles: progress blue
 * for what builds the plan, the kinds' hues for what they are in the app, violet for what's earned.
 */
export type FeatureHue =
  | "brain"
  | "conversation"
  | "mindMap"
  | "mock"
  | "review"
  | "success"
  | "warning";

export const FEATURE_HUES: Readonly<Record<FeatureSlug, FeatureHue>> = {
  certificates: "brain",
  challenges: "mock",
  "conversation-practice": "conversation",
  "hands-on-practice": "success",
  "mind-maps": "mindMap",
  "mistake-review": "review",
  "mock-exams": "mock",
  "personal-tutor": "conversation",
  "short-lessons": "success",
  "skip-what-you-know": "success",
  "spaced-review": "review",
  "study-plan": "success",
  "study-reminders": "warning",
  "writing-feedback": "conversation",
  "your-own-material": "success",
};
