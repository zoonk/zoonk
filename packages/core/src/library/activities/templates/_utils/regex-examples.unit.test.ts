import { describe, expect, it } from "vitest";
import { acceptedSamples } from "./regex-examples";
import { acceptedSamples as browserAccepts } from "./regex-examples.browser";

describe(acceptedSamples, () => {
  it.each([
    { flags: "u", samples: ["aa", "ab"], source: String.raw`^(a)\1$` },
    { flags: "iu", samples: ["É", "e"], source: "^é$" },
    { flags: "u", samples: ["🦉", "ab"], source: "^.$" },
    { flags: "gu", samples: ["a", "a"], source: "a" },
    { flags: "yu", samples: ["a", "a"], source: "a" },
  ])("keeps JavaScript semantics for /$source/$flags", ({ flags, samples, source }) => {
    expect(acceptedSamples(new RegExp(source, flags), samples)).toStrictEqual(
      browserAccepts(new RegExp(source, flags), samples),
    );
  });

  it("treats pattern text as data, never executable JavaScript", () => {
    const text = '"); throw new Error("injected"); //';
    const regex = new RegExp(text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`), "u");

    expect(acceptedSamples(regex, [text, "other"])).toStrictEqual([true, false]);
  });

  it("gives up on a pattern that would keep a server busy", () => {
    expect(acceptedSamples(/^(?:a|a)*b$/u, ["a".repeat(40)])).toBeNull();
  });
});
