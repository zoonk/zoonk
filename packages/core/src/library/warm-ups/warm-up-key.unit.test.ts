import { describe, expect, it } from "vitest";
import { getWarmUpKey } from "./warm-up-key";

const shared = {
  generalGoal: "  Apí culture! ",
  language: "en",
  ownerId: null,
  targetLanguage: null,
};

describe(getWarmUpKey, () => {
  it("separates kinds and language pairs", () => {
    expect(getWarmUpKey({ ...shared, kind: "exam" })).toBe("exam::api-culture");

    expect(getWarmUpKey({ ...shared, kind: "language", targetLanguage: "es" })).toBe(
      "language:es:api-culture",
    );
  });

  it("does not name private, unexplained or empty subjects", () => {
    expect(getWarmUpKey({ ...shared, kind: "learn", ownerId: "learner" })).toBeNull();
    expect(getWarmUpKey({ ...shared, generalGoal: null, kind: "learn" })).toBeNull();
    expect(getWarmUpKey({ ...shared, generalGoal: " ! ", kind: "learn" })).toBeNull();
    expect(getWarmUpKey({ ...shared, kind: "explain" })).toBeNull();
  });
});
