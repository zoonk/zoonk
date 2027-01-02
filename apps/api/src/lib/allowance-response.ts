import { type Allowance } from "@zoonk/core/entitlements/contract";

export function serializeAllowance({
  allowance,
  coveredBy,
}: {
  allowance: Allowance | null;
  /** The company that pays for what this person learns alone. */
  coveredBy: string | null;
}) {
  return allowance
    ? {
        ...allowance,
        coveredBy,
        items: allowance.items.map((item) => ({
          ...item,
          availableAt: item.availableAt?.toISOString() ?? null,
        })),
        resets: { day: allowance.resets.day.toISOString() },
      }
    : null;
}
