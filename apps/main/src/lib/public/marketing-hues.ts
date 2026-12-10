import { type FeatureSlug, type MarketingSlug, isSolutionSlug } from "./marketing-pages";
import { SOLUTION_MARKS } from "./solution-marks";

/**
 * The hue a page's stage and mark take, only from the app's own roles: progress blue for what
 * builds the plan, the kinds' hues for what they are in the app, violet for what's earned. A
 * solution takes its subject's hue through `data-subject`.
 */
export type FeatureHue =
  | "brain"
  | "conversation"
  | "mindMap"
  | "mock"
  | "review"
  | "success"
  | "warning";

export type StageHue = FeatureHue | "subject";

export const FEATURE_HUES: Readonly<Record<FeatureSlug, FeatureHue>> = {
  certificates: "brain",
  challenges: "mock",
  "conversation-practice": "conversation",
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

/** The attributes a stage or a tile sets so the page's CSS gives it the page's hue. */
export function getHueAttributes(slug: MarketingSlug): {
  "data-stage-hue": StageHue;
  "data-subject"?: string;
} {
  if (isSolutionSlug(slug)) {
    return { "data-stage-hue": "subject", "data-subject": SOLUTION_MARKS[slug].subject };
  }

  return { "data-stage-hue": FEATURE_HUES[slug] };
}
