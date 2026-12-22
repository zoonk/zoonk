import { expect, test } from "vitest";
import { appRelease } from "./app-release.mts";

test("numbers a release's builds higher than every release before it", () => {
  expect(appRelease("v2.14.0")).toStrictEqual({
    build: 2_014_000,
    tags: ["ios-v2.14.0", "android-v2.14.0"],
    version: "2.14.0",
  });

  const builds = ["v2.14.0", "v2.14.1", "v2.15.0", "v3.0.0"].map((tag) => appRelease(tag).build);

  expect(builds).toStrictEqual(builds.toSorted((left, right) => left - right));
});

test.each(["main", "v2.14", "v2.14.0-beta.1", "ios-v2.14.0", "v2.1000.0", "v2.14.0;id"])(
  "refuses %s, which would ship a wrong number",
  (tag) => {
    expect(() => appRelease(tag)).toThrow(tag);
  },
);
