import { expect, test } from "vitest";
import { staleMeasurements } from "./instruction-measurements.mts";

const found = (markdown: string) => staleMeasurements(markdown).map(({ text }) => text);

test("reports what one run measured and the day it did", () => {
  expect(
    found(
      [
        "A repeat preview of Main is ready about 26 seconds sooner.",
        "Continuing from an old build took about 15 seconds longer.",
        "An idle dev stack holds about 8 GB.",
        "They thought 45 to 95% less on the plan (28 Dec 2026).",
        "Continuing from it, v2.16.0 took Sites 17 minutes on 8 GB.",
      ].join("\n"),
    ),
  ).toStrictEqual([
    "26 seconds sooner",
    "15 seconds longer",
    "took about 15 seconds",
    "holds about 8 GB",
    "45 to 95% less",
    "(28 Dec 2026)",
    "took Sites 17 minutes",
  ]);
});

test("keeps numbers that are the rule, and examples", () => {
  expect(
    found(
      [
        "A press gets its answer in 150–200 ms, and one blink follows about 2 s later.",
        "Slightly worse is up to 10% slower.",
        "An app released before 2026-11-01 still needs this field.",
        "Up to 8 MB each, and keep each test under 20 seconds.",
        "`--since 2026-11-01`, or a headline such as “Builds, up to 41% faster”.",
        "> Made Static Generation up to 28% faster",
        "```",
        "Startup 2.4 s faster on 2026-12-01",
        "```",
      ].join("\n"),
    ),
  ).toStrictEqual([]);
});
