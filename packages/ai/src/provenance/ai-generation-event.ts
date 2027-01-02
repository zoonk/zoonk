/** What Zoonk pays for that `pnpm ai:spend` shows apart from everything else. */
export const SPENT_ON = ["teams-law-course"] as const;
export type SpentOn = (typeof SPENT_ON)[number];

export type AiGenerationContext = {
  /** Omit it for system work no learner triggered. */
  distinctId?: string;
  goalId?: string;
  /** The company money set aside for this work. Its calls are saved with the company as payer. */
  holdId?: string;
  /** Defaults to shared. */
  contentScope?: "personal" | "shared";
  spentOn?: SpentOn;
  traceId?: string;
};
