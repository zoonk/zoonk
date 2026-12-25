import { describe, expect, it } from "vitest";
import { contentTime, parseTree } from "./reuse-build.mts";

describe("times that let Xcode reuse a restored build", () => {
  it("the same content keeps its time and changed content gets another", () => {
    const before = contentTime("c1a76ee0005f99898002c84e7b53af517a9be193");

    expect(contentTime("c1a76ee0005f99898002c84e7b53af517a9be193")).toBe(before);
    expect(contentTime("c1a76ef0005f99898002c84e7b53af517a9be193")).not.toBe(before);
  });

  it("every time is a whole second before any build", () => {
    const latest = contentTime("ffffffffffffffffffffffffffffffffffffffff");

    expect(Number.isInteger(latest)).toBe(true);
    expect(latest).toBeLessThan(Date.now() / 1000);
    expect(contentTime("0000000000000000000000000000000000000000")).toBeLessThan(latest);
  });

  it("reads each entry's hash, keeping spaces and tabs in its path", () => {
    const tree =
      "100644 blob c1a76ee0005f99898002c84e7b53af517a9be193\tZoonk/App/ZoonkApp.swift\0" +
      "100755 blob 0b2c3d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4\tZoonk/Resources/App Icon.png\0" +
      "100644 blob 5f60718293a4b5c6d7e8f9a0b1c2d3e40b2c3d4e\tZoonk/Chart\tNotes.md\0";

    expect(parseTree(tree)).toStrictEqual([
      { hash: "c1a76ee0005f99898002c84e7b53af517a9be193", name: "Zoonk/App/ZoonkApp.swift" },
      { hash: "0b2c3d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4", name: "Zoonk/Resources/App Icon.png" },
      { hash: "5f60718293a4b5c6d7e8f9a0b1c2d3e40b2c3d4e", name: "Zoonk/Chart\tNotes.md" },
    ]);
  });
});
