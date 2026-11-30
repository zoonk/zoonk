import { describe, expect, it } from "vitest";
import { matchesSharedSecret } from "./shared-secret";

describe(matchesSharedSecret, () => {
  it("matches the secret as a header delivers it", () => {
    const header = new Headers({ "x-secret": "expected\n" }).get("x-secret");

    expect(matchesSharedSecret("expected", header)).toBe(true);
    expect(matchesSharedSecret("expected\n", header)).toBe(true);
    expect(matchesSharedSecret(" expected\r\n", "expected")).toBe(true);

    expect(
      matchesSharedSecret("expected\u00A0", new Headers({ x: "expected\u00A0" }).get("x")),
    ).toBe(true);
  });

  it.each([
    ["a wrong secret", "expected", "wrong"],
    ["a longer secret", "expected", "expected-and-more"],
    ["no header", "expected", null],
    ["an empty header", "expected", ""],
    ["no configured secret", undefined, "expected"],
    ["an empty configured secret", "", ""],
    ["a blank configured secret", " \n", ""],
    ["a secret whose no-break space a header keeps", "expected\u00A0", "expected"],
  ])("refuses %s", (_case, configured, supplied) => {
    expect(matchesSharedSecret(configured, supplied)).toBe(false);
  });
});
