/**
 * Cents of a month's AI that are charged. A contract can have AI inside its price up to an amount, and then only
 * what goes past it is. One that never spoke of AI (`aiInside` null) charges none.
 */
export function countAiOwed(
  cents: number,
  contract: { aiInside: boolean | null; aiInsideUpTo: bigint | null } | null,
): number {
  if (!contract) {
    return cents;
  }

  return contract.aiInside === null ? 0 : Math.max(0, cents - Number(contract.aiInsideUpTo ?? 0n));
}
