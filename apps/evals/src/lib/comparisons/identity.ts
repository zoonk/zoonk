import { sha256 } from "@zoonk/utils/sha256";

export const caseRunKey = ({ caseId, run }: { caseId: string; run: number }) => `${caseId}-${run}`;

export function hashJson(value: unknown) {
  const canonical = JSON.stringify(value, (_key, nested: unknown) => {
    if (nested instanceof RegExp) {
      return { $regexp: nested.source, flags: nested.flags };
    }

    if (!nested || typeof nested !== "object" || Array.isArray(nested)) {
      return nested;
    }

    const entries = Object.entries(nested).toSorted(([left], [right]) =>
      left < right ? -1 : Number(left > right),
    );

    return Object.fromEntries(entries);
  });

  return sha256(canonical);
}
