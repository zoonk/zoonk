import { describe, expect, it } from "vitest";
import fixtures from "../../../../../../packages/core/fixtures/today.json";
import { todayResponseSchema } from "./today";

describe("today fixtures", () => {
  it.each(Object.entries(fixtures))("parses %s", (_, fixture) => {
    expect(todayResponseSchema.parse(fixture)).toStrictEqual(fixture);
  });
});
