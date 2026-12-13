import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { describe, expect, it } from "vitest";
import { readStoredItem } from "./read-stored-item";

describe(readStoredItem, () => {
  it("leaves out content that doesn't match its format, reported once under the format", () => {
    const sent = recordFailureReports();

    expect(
      readStoredItem({ format: "order", item: { content: {}, format: "order", id: "item-1" } }),
    ).toBeNull();

    expect(sent).toStrictEqual([
      {
        error: expect.any(Error),
        key: "order",
        operation: "Item content doesn't match its format",
        tags: { "item.id": "item-1" },
      },
    ]);
  });
});
