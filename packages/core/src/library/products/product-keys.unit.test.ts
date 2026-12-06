import { describe, expect, it } from "vitest";
import { namesAnyProduct, toNameKey, toRegistrableDomain, toVersionKey } from "./product-keys";

describe(toNameKey, () => {
  it("gives the ways learners write a product one key", () => {
    expect(
      ["Next.js", "next js", "NextJS", " NEXT-JS "].map((name) => toNameKey(name)),
    ).toStrictEqual(["nextjs", "nextjs", "nextjs", "nextjs"]);
  });

  it("keeps versions apart that differ only in where their numbers break", () => {
    expect(toNameKey("Python 3.12")).not.toBe(toNameKey("Python 3.1.2"));
    expect(toNameKey("Python 3 12")).toBe(toNameKey("Python 3.12"));
    expect(toNameKey("Windows 11 24H2")).toBe("windows11.24h2");
  });
});

describe(toVersionKey, () => {
  it("treats a leading v as part of the way versions are written", () => {
    expect(["v16", "16", "V16"].map((version) => toVersionKey(version))).toStrictEqual([
      "16",
      "16",
      "16",
    ]);

    expect(toVersionKey("Vista")).toBe("vista");
    expect(toVersionKey("3.12")).not.toBe(toVersionKey("3.1.2"));
  });
});

describe(toRegistrableDomain, () => {
  it("tells apart two sites hosted on one platform", () => {
    expect(toRegistrableDomain("https://first.github.io/docs")).toBe("first.github.io");
    expect(toRegistrableDomain("https://second.github.io/docs")).toBe("second.github.io");
  });
});

describe(namesAnyProduct, () => {
  it("finds another product's name in whole words, outside the words naming this product", () => {
    const own = ["Orbit Server"];
    const keys = ["orbit", "cometphone"];

    expect(
      ["| Orbit Server | 1.36 |", "| Orbit | 2.0 |", "Comet Phone 1.37", "Cometphones 4"].map(
        (text) => namesAnyProduct({ keys, own, text }),
      ),
    ).toStrictEqual([false, true, true, false]);
  });

  it("reads punctuation as a word boundary, keeping a dotted version whole", () => {
    expect([
      namesAnyProduct({ keys: ["cometphone"], own: [], text: "Comet Phone:2.0 | 2024-05-04" }),
      namesAnyProduct({ keys: ["orbit2"], own: [], text: "Orbit 2.0" }),
    ]).toStrictEqual([true, false]);
  });
});
