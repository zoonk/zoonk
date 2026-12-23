import { describe, expect, it } from "vitest";
import { type StoreBuilds, raiseProblems, supportedBuilds } from "./store-builds.mts";

const android = { oldest: "2.9.0", since: "2026-12-01" };
const ios = { oldest: "2.9.0", since: "2026-12-01" };
const main: StoreBuilds = { android, handled: [], ios };

const tags = new Map(
  ["2.8.0", "2.9.0", "2.10.1", "2.13.0"].flatMap((version) => [
    [`ios-v${version}`, `ios ${version}`],
    [`android-v${version}`, `android ${version}`],
  ]),
);

function supported(storeBuilds: StoreBuilds, today: string) {
  return supportedBuilds({ storeBuilds, tags, today }).map(({ tag }) => tag);
}

describe("The builds the check protects", () => {
  it("are each platform's from its oldest one on", () => {
    expect(
      supported({ ...main, android: { ...android, oldest: "2.10.1" } }, "2026-12-22"),
    ).toStrictEqual([
      "ios-v2.13.0",
      "ios-v2.10.1",
      "ios-v2.9.0",
      "android-v2.13.0",
      "android-v2.10.1",
    ]);
  });

  it("include the ones below a raised oldest for 14 days, and none that left before it", () => {
    const raised = { ...main, ios: { before: "2.9.0", oldest: "2.13.0", since: "2026-12-10" } };

    const iosOn = (today: string) =>
      supported(raised, today).filter((tag) => tag.startsWith("ios-"));

    expect(iosOn("2026-12-23")).toStrictEqual(["ios-v2.13.0", "ios-v2.10.1", "ios-v2.9.0"]);
    expect(iosOn("2026-12-24")).toStrictEqual(["ios-v2.13.0"]);
  });

  it("are never none: a missing tag stops the check", () => {
    expect(() =>
      supportedBuilds({ storeBuilds: main, tags: new Map(), today: "2026-12-22" }),
    ).toThrow("ios-v2.9.0");
  });
});

function problems(storeBuilds: StoreBuilds) {
  return raiseProblems({ main, storeBuilds, today: "2026-12-22" });
}

describe("Raising the oldest build", () => {
  const raised = { before: "2.9.0", oldest: "2.13.0", since: "2026-12-22" };

  it("takes today's date and the oldest build still protected", () => {
    expect(problems(main)).toStrictEqual([]);
    expect(problems({ ...main, ios: raised })).toStrictEqual([]);
  });

  it.each([
    ["a past date", { ...raised, since: "2026-12-01" }],
    ["no build to keep protecting", { oldest: "2.13.0", since: "2026-12-22" }],
  ])("fails with %s, which would drop builds at once", (_name, changed) => {
    expect(problems({ ...main, ios: changed })).toHaveLength(1);
  });

  it.each([
    ["is raised again", { before: "2.9.0", oldest: "2.13.0", since: "2026-12-22" }, 0],
    ["is raised again from there", { before: "2.10.1", oldest: "2.13.0", since: "2026-12-22" }, 1],
    ["comes back down in part", { before: "2.9.0", oldest: "2.10.0", since: "2026-12-15" }, 0],
    ["comes back down without them", { oldest: "2.10.0", since: "2026-12-22" }, 1],
    [
      "comes back down with fewer days",
      { before: "2.9.0", oldest: "2.10.0", since: "2026-12-10" },
      1,
    ],
    ["comes back down whole", ios, 0],
  ])("keeps the builds already leaving when oldest %s", (_name, changed, count) => {
    const leaving = { before: "2.9.0", oldest: "2.10.1", since: "2026-12-15" };

    expect(
      raiseProblems({
        main: { ...main, ios: leaving },
        storeBuilds: { ...main, ios: changed },
        today: "2026-12-22",
      }),
    ).toHaveLength(count);
  });
});
