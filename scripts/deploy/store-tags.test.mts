import { expect, test } from "vitest";
import { type Submission, reachedStores, unusedTags } from "./store-tags.mts";

const TAGS = ["ios-v2.13.0", "android-v2.13.0", "ios-v2.14.0", "android-v2.14.0"];

function submission(change: Partial<Submission> = {}): Submission {
  return { id: 1, over: true, reached: [], release: "v2.14.0", ...change };
}

test("a refused submission's builds stop being protected, and builds no submission names stay", () => {
  expect(unusedTags(TAGS, [submission()])).toStrictEqual(["ios-v2.14.0", "android-v2.14.0"]);
});

test("a build that reached its store stays protected, whatever a later submission of it does", () => {
  expect(unusedTags(TAGS, [submission(), submission({ id: 2, reached: ["ios"] })])).toStrictEqual([
    "android-v2.14.0",
  ]);
});

test("a build whose submission can still be approved stays protected", () => {
  expect(unusedTags(TAGS, [submission(), submission({ id: 2, over: false })])).toStrictEqual([]);
});

test("only a job that ran counts as reaching its store", () => {
  const job = { conclusion: "failure", name: "ios", runner_id: 0, steps: [] };

  expect(reachedStores([job, { ...job, name: "protect", runner_id: 7 }])).toStrictEqual([]);
  expect(reachedStores([job, { ...job, name: "android", steps: [{}] }])).toStrictEqual(["android"]);
  expect(reachedStores([job, { ...job, runner_id: 7 }])).toStrictEqual(["ios"]);
});
