export type AiGenerationContext = {
  /** Omit it for system work no learner triggered. */
  distinctId?: string;
  goalId?: string;
  /** The company money set aside for this work. Its calls are saved with the company as payer. */
  holdId?: string;
  /** The school whose lock let the call out. Its calls are saved with the school as payer. */
  schoolId?: string;
  /** Defaults to shared. */
  contentScope?: "personal" | "shared";
  traceId?: string;
};
