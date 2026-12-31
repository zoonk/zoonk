import { type Allowance } from "@zoonk/core/entitlements/contract";

export function serializeAllowance(allowance: Allowance | null) {
  return allowance
    ? {
        ...allowance,
        items: allowance.items.map((item) => ({
          ...item,
          availableAt: item.availableAt?.toISOString() ?? null,
        })),
        resets: { day: allowance.resets.day.toISOString() },
      }
    : null;
}
