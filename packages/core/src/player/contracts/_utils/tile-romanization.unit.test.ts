import { describe, expect, it } from "vitest";
import { getTileRomanization } from "./tile-romanization";

describe(getTileRomanization, () => {
  it("drops the romanization of a tile in Latin letters", () => {
    expect(getTileRomanization({ romanization: "džem", word: "džem" })).toBeNull();
  });

  it("keeps the reading of a tile mixing Latin letters with another script", () => {
    expect(getTileRomanization({ romanization: "T shatsu", word: "Tシャツ" })).toBe("T shatsu");
  });
});
