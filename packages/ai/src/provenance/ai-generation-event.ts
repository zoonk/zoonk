/** What Zoonk pays for that `pnpm ai:spend` shows apart from everything else. */
export const SPENT_ON = ["teams-law-course"] as const;
export type SpentOn = (typeof SPENT_ON)[number];

export type AiGenerationContext = {
  /** Omit it for system work no learner triggered. */
  distinctId?: string;
  goalId?: string;
  /** The company money set aside for this work. Its calls are saved with the company as payer. */
  holdId?: string;
  /** The school whose lock let the call out. Its calls are saved with the school as payer. */
  schoolId?: string;
  /** The piece of official content it's part of, so its cost is counted once, with the rest of the piece's. */
  writingId?: string;
  /** Defaults to shared. */
  contentScope?: "personal" | "shared";
  spentOn?: SpentOn;
  traceId?: string;
};
