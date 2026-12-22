import { describe, expect, it } from "vitest";
import { type StoredChange } from "../../../content-fixes/contract";
import { toReviewItems } from "./review-items";

const NAMES = { pictures: new Map(), screens: new Map(), titles: new Map() };

describe(toReviewItems, () => {
  it("says something changes when no line can show it, so nobody approves it unseen", () => {
    const change = {
      fields: [{ after: { enabled: true }, before: { enabled: false }, field: "newSetting" }],
      id: "site",
      model: "BrandSite",
      op: "set",
    } as unknown as StoredChange;

    expect(toReviewItems(change, NAMES as never)).toStrictEqual([{ kind: "unseen" }]);
  });
});
