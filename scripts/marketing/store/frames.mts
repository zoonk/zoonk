import {
  type STORE_MARKETS,
  type StoreFrame,
} from "../../../apps/main/src/lib/public/store-frames.ts";

export const STORE_FRAMES = {
  "conversation-practice": [
    "intro",
    "speaking",
    "feedback",
    "tutor",
    "plan",
    "work",
    "earth",
    "duel",
    "lesson",
    "exam",
  ],
  default: [
    "plan",
    "lesson",
    "tutor",
    "exam",
    "work",
    "speaking",
    "earth",
    "motion",
    "mock",
    "duel",
  ],
  "exam-prep": [
    "examPlan",
    "exam",
    "retry",
    "mock",
    "tutor",
    "work",
    "speaking",
    "earth",
    "motion",
    "duel",
  ],
  "language-learning": [
    "languagePlan",
    "reply",
    "feedback",
    "tutor",
    "lesson",
    "earth",
    "work",
    "duel",
    "exam",
    "motion",
  ],
  "mock-exams": [
    "mock",
    "result",
    "review",
    "exam",
    "tutor",
    "work",
    "earth",
    "duel",
    "speaking",
    "motion",
  ],
} as const satisfies Record<string, readonly StoreFrame[]>;
export type StoreListing = keyof typeof STORE_FRAMES;

const PLAY_LIMIT = 8;
export function listingFrames(
  listing: StoreListing,
  store: keyof typeof STORE_MARKETS,
): readonly StoreFrame[] {
  const frames = STORE_FRAMES[listing];

  if (store === "apple") {
    return frames;
  }

  return listing === "default"
    ? frames.filter((id) => id !== "motion" && id !== "mock")
    : frames.slice(0, PLAY_LIMIT);
}
