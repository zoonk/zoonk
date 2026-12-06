import { describe, expect, it } from "vitest";
import { compareLinks, toggleLink } from "./cause-effect-links";

describe(toggleLink, () => {
  it("adds a new link and removes an existing one", () => {
    const added = toggleLink([], { from: "plow", to: "dust" });

    expect(added).toStrictEqual([{ from: "plow", to: "dust" }]);
    expect(toggleLink(added, { from: "plow", to: "dust" })).toStrictEqual([]);
  });
});

describe(compareLinks, () => {
  it("marks right and wrong links and lists the missed ones", () => {
    const expected = [
      { from: "plow", to: "dust" },
      { from: "drought", to: "dust" },
    ];

    expect(
      compareLinks(
        [
          { from: "plow", to: "dust" },
          { from: "dust", to: "plow" },
        ],
        expected,
      ),
    ).toStrictEqual([
      { from: "plow", state: "correct", to: "dust" },
      { from: "dust", state: "incorrect", to: "plow" },
      { from: "drought", state: "missed", to: "dust" },
    ]);
  });
});
