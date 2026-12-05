import { describe, expect, it } from "vitest";
import { getOptionCharacterTarget, getScreenCharacterTarget } from "./screen-length";

describe(getScreenCharacterTarget, () => {
  it("halves the target for languages whose script counts twice", () => {
    expect(getScreenCharacterTarget("pt")).toBe(250);
    expect(getScreenCharacterTarget("tr")).toBe(250);
    expect(getScreenCharacterTarget("ja")).toBe(125);
    expect(getScreenCharacterTarget("ko")).toBe(125);
  });
});

describe(getOptionCharacterTarget, () => {
  it("halves the target for languages whose script counts twice", () => {
    expect(getOptionCharacterTarget("en")).toBe(60);
    expect(getOptionCharacterTarget("zh")).toBe(30);
  });
});
