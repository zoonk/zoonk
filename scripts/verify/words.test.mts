import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { pageKind } from "./words.mts";

describe("the kind of page a path is", () => {
  it("tells the product's own screens from long-form and marketing pages", () => {
    assert.deepEqual(
      [
        "/learn/abc",
        "/pt/privacy",
        "/b/zoonk/c/math/ch/algebra/l/what-is-x",
        "/",
        "/pt",
        "/b/zoonk/c/math",
        "/courses/math",
        "/pricing/brl",
        "/plan-link/abc",
        "/c/ABC123",
        "/blog",
        "/today",
        "/learning",
        "/plan",
      ].map((path) => pageKind("main", path)),
      [
        ...Array.from({ length: 3 }, () => "long-form"),
        ...Array.from({ length: 8 }, () => "marketing"),
        ...Array.from({ length: 3 }, () => "app"),
      ],
    );

    assert.equal(pageKind("blog", "/some-post"), "marketing");
  });
});
