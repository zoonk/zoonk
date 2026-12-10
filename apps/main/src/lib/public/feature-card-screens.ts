/**
 * The screen each feature's card shows, as a near-square crop of the part that matters. The stills
 * script reads it too, so only these screens get a card's crop: it imports nothing, so a script can.
 */
export const FEATURE_CARD_SCREENS = {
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
} as const;
