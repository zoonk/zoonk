import { describe, expect, it } from "vitest";
import { getPathname } from "./navigation";

describe("catalog formatting", () => {
  it("keeps public URLs on the language code", () => {
    expect(getPathname({ href: "/plan", locale: "es-MX" })).toBe("/es/plan");
    expect(getPathname({ href: "/plan", locale: "es" })).toBe("/es/plan");
    expect(getPathname({ href: "/plan", locale: "en" })).toBe("/plan");
  });
});
