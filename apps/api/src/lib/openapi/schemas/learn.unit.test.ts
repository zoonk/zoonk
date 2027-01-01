import { describe, expect, it } from "vitest";
import fixtures from "../../../../../../packages/core/fixtures/learn.json";
import { learnResponseSchema } from "./learn";

describe("learn fixtures", () => {
  it.each(Object.entries(fixtures))("parses %s", (_, fixture) => {
    expect(learnResponseSchema.parse(fixture)).toStrictEqual(fixture);
  });
});
