import { describe, expect, it } from "vitest";
import fixtures from "../../../../../../packages/core/fixtures/today.json";
import { todayViewResponseSchema } from "./today";

describe("today fixtures", () => {
  it.each(Object.entries(fixtures))("parses %s", (_, fixture) => {
    expect(todayViewResponseSchema.parse(fixture)).toStrictEqual(fixture);
  });
});
