const NON_FACT_KEYS = new Set(["citation", "citations", "key", "scores"]);

export function countFacts(value: unknown): number {
  if (Array.isArray(value)) {
    return value.reduce<number>((sum, item) => sum + countFacts(item), 0);
  }

  if (value && typeof value === "object") {
    return Object.entries(value)
      .filter(([key]) => !NON_FACT_KEYS.has(key))
      .reduce((sum, [, item]) => sum + countFacts(item), 0);
  }

  return value === null || value === undefined || value === "" ? 0 : 1;
}

/** A part that can't be paired across two readings comes whole from the one that confirmed more of it. */
export function saysMore<T>({ read, stored }: { read: T; stored: T }): T {
  return countFacts(stored) > countFacts(read) ? stored : read;
}

function isGap(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** The reading's own values, with what it left out taken from the other reading of the same notice. */
export function fillGaps<T extends object>({ read, stored }: { read: T; stored: T }): T {
  const own = new Map(Object.entries(read));

  const gaps = Object.entries(stored).filter(
    ([key, value]) => !isGap(value) && isGap(own.get(key)),
  );

  return gaps.length > 0 ? { ...read, ...Object.fromEntries(gaps) } : read;
}
