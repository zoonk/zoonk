import { expect, test } from "vitest";
import { numstatLines } from "./review-growth.mts";

test("numstat counts added and removed lines, and a binary file counts nothing", () => {
  expect(
    numstatLines(
      "40\t2\tpackages/core/src/plan.ts\n-\t-\tapps/main/public/logo.png\n0\t7\tAGENTS.md",
    ),
  ).toBe(49);

  expect(numstatLines("")).toBe(0);
});
