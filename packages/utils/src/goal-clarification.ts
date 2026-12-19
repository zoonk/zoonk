export const UNCLEAR_REASONS = ["exam", "vague"] as const;
export type UnclearReason = (typeof UNCLEAR_REASONS)[number];

export function isUnclearReason(value: unknown): value is UnclearReason {
  return UNCLEAR_REASONS.some((reason) => reason === value);
}
