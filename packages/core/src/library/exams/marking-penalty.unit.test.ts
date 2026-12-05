import { describe, expect, it } from "vitest";
import { normalizePenalty } from "./marking-penalty";

describe(normalizePenalty, () => {
  it.each([
    [0.3, 0.3],
    [0.333, 1 / 3],
    [0.1667, 1 / 6],
    [0.318, 0.318],
    [0.33, 1 / 3],
    [0.66, 2 / 3],
    [0.67, 2 / 3],
    [0.249, 0.249],
    [1.33, 1 + 1 / 3],
    [0.6667, 2 / 3],
    [0.12, 0.12],
    [0.3301, 0.3301],
  ])(
    "normalizes %s only when its stated digits match a unique rounded or truncated fraction",
    (input, expected) => {
      expect(normalizePenalty(input)).toBe(expected);
    },
  );
});
