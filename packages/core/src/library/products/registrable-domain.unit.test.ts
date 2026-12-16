import { describe, expect, it } from "vitest";
import { toRegistrableDomain } from "./registrable-domain";

describe(toRegistrableDomain, () => {
  it("tells apart two sites hosted on one platform", () => {
    expect(toRegistrableDomain("https://first.github.io/docs")).toBe("first.github.io");
    expect(toRegistrableDomain("https://second.github.io/docs")).toBe("second.github.io");
  });
});
