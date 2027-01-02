import { describe, expect, it } from "vitest";
import { getNumber, mapJsonStrings } from "./json";

describe(getNumber, () => {
  it("reads a numeric property from an unknown object", () => {
    expect(getNumber({ statusCode: 401 }, "statusCode")).toBe(401);
  });

  it("reads a numeric string property from an unknown object", () => {
    expect(getNumber({ statusCode: "401" }, "statusCode")).toBe(401);
  });

  it("returns null when a string property is not numeric", () => {
    expect(getNumber({ statusCode: "not-found" }, "statusCode")).toBeNull();
  });

  it("returns null when a string property is empty", () => {
    expect(getNumber({ statusCode: " " }, "statusCode")).toBeNull();
  });
});

describe(mapJsonStrings, () => {
  it("rewrites every text and leaves a date as it is", () => {
    const at = new Date("2026-12-25T07:00:00Z");
    const sent = { at, lines: [{ words: "hi" }, null, 3] };

    expect(mapJsonStrings(sent, (text) => text.toUpperCase())).toStrictEqual({
      at,
      lines: [{ words: "HI" }, null, 3],
    });
  });
});
