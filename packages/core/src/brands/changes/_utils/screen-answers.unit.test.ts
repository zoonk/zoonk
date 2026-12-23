import { activityContentFixtures, regionPractice } from "@zoonk/testing/fixtures/activity-contents";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { getActivityExpected } from "../../../library/activities/activity-expected";
import { activityContentSchema } from "../../../library/activities/activity-templates";
import { sceneSolution } from "../../../library/activities/templates/scene";
import { changesLine, readScreen } from "./screen-lines";

type Json = JsonObject[string] | undefined;

function listPaths(value: Json, path: string[] = []): string[][] {
  if (typeof value !== "object" || value === null) {
    return [path];
  }

  return [
    path,
    ...Object.entries(value).flatMap(([key, child]) => listPaths(child, [...path, key])),
  ];
}

function readAt(value: Json, path: readonly string[]): Json {
  return path.reduce<Json>((current, key) => {
    if (Array.isArray(current)) {
      return current[Number(key)];
    }

    return isJsonObject(current) ? current[key] : undefined;
  }, value);
}

function withValue(content: JsonObject, path: readonly string[], value: Json): JsonObject {
  const copy = structuredClone(content);
  const parent = readAt(copy, path.slice(0, -1));

  if (typeof parent === "object" && parent !== null) {
    Reflect.set(parent, path.at(-1) ?? "", value);
  }

  return copy;
}

/** Everything the answer key could name instead: another id, the other side, a nearby number. */
function listOthers(content: JsonObject, path: readonly string[]): Json[] {
  const value = readAt(content, path);

  if (typeof value === "boolean") {
    return [!value];
  }

  if (typeof value === "number") {
    return [value + 1, 1 - value];
  }

  if (typeof value !== "string" || path.at(-1) === "id") {
    return isJsonObject(value) ? [undefined] : [];
  }

  const ids = listPaths(content)
    .filter((other) => other.at(-1) === "id")
    .map((other) => readAt(content, other));

  return [...ids, "absolute", "any", "fixed", "left", "relative", "right"].filter(
    (other) => other !== value,
  );
}

function readKey(content: JsonObject): string | null {
  const parsed = activityContentSchema.safeParse(content);

  if (!parsed.success) {
    return null;
  }

  try {
    const { data } = parsed;

    return JSON.stringify(
      data.template === "scene" ? sceneSolution(data.fields) : getActivityExpected(data),
    );
  } catch {
    return null;
  }
}

function read(after: JsonObject): string {
  return JSON.stringify(readScreen({ after, before: null }).lines);
}

/** What an approver can't tell apart although another answer is right. */
function findHidden(content: JsonObject): string[] {
  const key = readKey(content);
  const shown = read(content);

  return listPaths(content).flatMap((path) =>
    listOthers(content, path).flatMap((other) => {
      const changed = withValue(content, path, other);
      const newKey = readKey(changed);
      const isAnother = newKey !== null && newKey !== key;
      const { lines } = readScreen({ after: changed, before: content });

      return isAnother && (read(changed) === shown || !lines.some((line) => changesLine(line)))
        ? [path.join(".")]
        : [];
    }),
  );
}

function sayAdded(content: object): string[] {
  return readScreen({ after: content, before: null }).lines.flatMap(({ after, correct }) =>
    correct?.after ? [`✓ ${after ?? ""}`] : (after ?? []),
  );
}

describe("what decides the right answer, in a review", () => {
  it.each([...Object.entries(activityContentFixtures), ["region", regionPractice] as const])(
    "reads differently once another answer is right: %s",
    (_, content) => {
      expect(findHidden(content as unknown as JsonObject)).toStrictEqual([]);
    },
  );

  it.each([
    [activityContentFixtures.categorize, ["fields", "groups"]],
    [activityContentFixtures.findError, ["fields", "steps"]],
  ])("reads differently once two of its parts trade ids", (content, list) => {
    const activity = content as unknown as JsonObject;
    const [first, second] = ["0", "1"].map((place) => [...list, place, "id"]);
    const [firstId, secondId] = [first ?? [], second ?? []].map((path) => readAt(activity, path));
    const traded = withValue(withValue(activity, first ?? [], secondId), second ?? [], firstId);

    expect(read(traded)).not.toBe(read(activity));
  });

  it("is told in the words a learner reads", () => {
    const { categorize, findError, matchPairs, processOrder } = activityContentFixtures;

    expect(sayAdded(categorize)).toContain("Burning wood → New substance");
    expect(sayAdded(findError)).toContain("✓ 2. Down 20%: 120 × 0.8 = 100");
    expect(sayAdded(matchPairs)).toContain("embarazada → pregnant");
    expect(sayAdded(processOrder)).toContain("1. Chlorophyll absorbs sunlight");
  });

  it.each([
    [{ options: [{ isCorrect: true, text: "A" }] }, { options: [{ isCorrect: false, text: "A" }] }],
    [
      { isTrue: true, statement: "A" },
      { isTrue: false, statement: "A" },
    ],
    [{ steps: ["A", "B"] }, { steps: ["B", "A"] }],
    [{ pairs: [{ left: "A", right: "1" }] }, { pairs: [{ left: "A", right: "2" }] }],
    [{ acceptedAnswers: ["A"] }, { acceptedAnswers: ["A", "B"] }],
    [
      { math: { answer: 1, tolerance: { kind: "absolute", value: 1 }, unit: "m" } },
      { math: { answer: 1, tolerance: { kind: "relative", value: 1 }, unit: "m" } },
    ],
  ])("changes with a practice question's answer: %j", (before, after) => {
    expect(readScreen({ after, before }).lines.some((line) => changesLine(line))).toBe(true);
    expect(sayAdded(after)).not.toStrictEqual(sayAdded(before));
  });
});
