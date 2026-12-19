export const UNCLEAR_REASONS = ["exam", "vague"] as const;
export type UnclearReason = (typeof UNCLEAR_REASONS)[number];
