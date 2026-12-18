import { describe, expect, it } from "vitest";
import { proveForm, proveWorldTake, worldCase } from "./proof";

const text = "The robot moves 2 m east and 5 m north.";

describe("a different view of the same case", () => {
  it("fills each quantity from the case in order and rejects changes to the scale, sign or slot identity", () => {
    const line = "A football player runs {0} m east and {1} m north.";

    expect(worldCase(text).text).toBe("The robot moves {0} m east and {1} m north.");

    expect(proveWorldTake({ line, scale: 1, text })).toBe(
      "A football player runs 2 m east and 5 m north.",
    );

    expect(proveWorldTake({ line, scale: 10, text })).toBeNull();

    for (const bad of [
      "{0} m north and {1} m east",
      "{0} m east and {1} miles north",
      "{0} m east minus {1} m north",
      "{1} east and {0} north",
      "{0} east and {0} north",
      "{0} east and 8 north",
      "-{0} east and {1} north",
      "{0}{1}",
      "{0} east and {1} north in 7 seconds",
    ]) {
      expect(proveWorldTake({ line: bad, scale: 1, text })).toBeNull();
    }
  });

  it("keeps invented measurements and unsupported quotes out of shared tables", () => {
    const table = { headings: ["East", "North"], rows: [["2 m", "5 m"]] };
    const input = { basis: text, content: JSON.stringify(table), form: "table" as const, text };

    expect(proveForm(input)).toStrictEqual({ form: "table", table });
    expect(proveForm({ ...input, basis: "A different case" })).toBeNull();
    expect(proveForm({ ...input, content: input.content.replace("5 m", "9 m") })).toBeNull();
  });
});
