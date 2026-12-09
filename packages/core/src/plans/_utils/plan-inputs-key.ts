import { createHash } from "node:crypto";

function compareText(a: unknown, b: unknown): number {
  const [left, right] = [String(a), String(b)];

  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}

function isMap(value: unknown): value is ReadonlyMap<unknown, unknown> {
  return value instanceof Map;
}

function isSet(value: unknown): value is ReadonlySet<unknown> {
  return value instanceof Set;
}

function toStable(value: unknown): unknown {
  if (isMap(value)) {
    return [...value]
      .toSorted(([a], [b]) => compareText(a, b))
      .map(([key, entry]) => [key, toStable(entry)]);
  }

  if (isSet(value)) {
    return [...value].toSorted(compareText).map((entry) => toStable(entry));
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map((entry) => toStable(entry));
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entry]) => entry !== undefined)
        .toSorted(([a], [b]) => compareText(a, b))
        .map(([key, entry]) => [key, toStable(entry)]),
    );
  }

  return value;
}

export function hashKeyed(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(toStable(value)))
    .digest("hex");
}
