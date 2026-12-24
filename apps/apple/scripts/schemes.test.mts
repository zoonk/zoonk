import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const schemes = path.resolve(import.meta.dirname, "../Zoonk.xcodeproj/xcshareddata/xcschemes");

describe("a scheme that runs UI tests", () => {
  it("captures screenshots, since stopping a video cuts the next test off 30 seconds in", () => {
    const recording = globSync("*.xcscheme", { cwd: schemes }).filter((scheme) => {
      const source = readFileSync(path.join(schemes, scheme), "utf8");

      return (
        source.includes("UITests.xctest") &&
        !source.includes('preferredScreenCaptureFormat = "screenshots"')
      );
    });

    expect(
      recording,
      'Set preferredScreenCaptureFormat = "screenshots" on its TestAction',
    ).toStrictEqual([]);
  });
});
