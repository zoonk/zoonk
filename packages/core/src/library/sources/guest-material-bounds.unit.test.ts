import { describe, expect, it } from "vitest";
import { findGuestMaterialBound } from "./guest-material-bounds";

describe(findGuestMaterialBound, () => {
  it("accepts a photo", () => {
    expect(findGuestMaterialBound({ pages: null, text: null, visualPages: [0] })).toBeNull();
  });

  it("accepts a one-page document", () => {
    expect(
      findGuestMaterialBound({ pages: 1, text: "Cells divide.", visualPages: [1] }),
    ).toBeNull();
  });

  it("refuses a second page, whether read as text or as pictures", () => {
    expect(findGuestMaterialBound({ pages: 2, text: "One\fTwo" })).toBe("pages");
    expect(findGuestMaterialBound({ pages: null, text: null, visualPages: [1, 2] })).toBe("pages");
  });

  it("refuses text past 12,000 characters instead of cutting it", () => {
    expect(findGuestMaterialBound({ pages: 1, text: "a".repeat(12_000) })).toBeNull();
    expect(findGuestMaterialBound({ pages: 1, text: "a".repeat(12_001) })).toBe("characters");
  });
});
