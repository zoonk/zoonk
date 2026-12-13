export const UNCLEAR_REASONS = ["exam", "task", "vague"] as const;
export type UnclearReason = (typeof UNCLEAR_REASONS)[number];
