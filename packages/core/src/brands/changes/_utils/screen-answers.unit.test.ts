import {
  activityContentFixtures,
  regionPractice,
  tableFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { getActivityExpected } from "../../../library/activities/activity-expected";
import { activityContentSchema } from "../../../library/activities/activity-templates";
import {
  isKeyedByPart,
  isPartId,
  isPartReference,
} from "../../../library/activities/part-references";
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

  if (typeof value !== "string" || isPartId(path)) {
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

/** Whether something else in the activity finds a part by `id`, so another part under it matters. */
function isNamed(content: JsonObject, id: Json): boolean {
  return listPaths(content).some(
    (path) =>
      (isPartReference(path) && readAt(content, path) === id) ||
      (isKeyedByPart(path.slice(0, -1)) && path.at(-1) === id),
  );
}

/** Every two parts of one list with one field the other way around, where another answer is right. */
function listTrades(content: JsonObject): { path: string; traded: JsonObject }[] {
  const key = readKey(content);

  return listPaths(content).flatMap((path) => {
    const list = readAt(content, path);
    const rows = Array.isArray(list) ? list : [];

    return rows.flatMap((row, index) =>
      rows.slice(index + 1).flatMap((other, offset) =>
        (isJsonObject(row) && isJsonObject(other) ? Object.keys(row) : []).flatMap((field) => {
          const [here, there] = [index, index + offset + 1].map((at) => [
            ...path,
            String(at),
            field,
          ]);

          const [mine, theirs] = [readAt(content, here ?? []), readAt(content, there ?? [])];
          const traded = withValue(withValue(content, here ?? [], theirs), there ?? [], mine);
          const now = readKey(traded);

          const isRenamed = field === "id" && !isNamed(content, mine) && !isNamed(content, theirs);

          return now === null || now === key || isRenamed
            ? []
            : [{ path: (here ?? []).join("."), traded }];
        }),
      ),
    );
  });
}

function sayAdded(content: object): string[] {
  return readScreen({ after: content, before: null }).lines.flatMap(({ after, correct }) =>
    correct?.after ? [`✓ ${after ?? ""}`] : (after ?? []),
  );
}

const { spreadsheet: _spreadsheet, ...purchases } = activityContentFixtures.fillTable.fields;

const activities = [
  ...Object.entries(activityContentFixtures),
  ...Object.entries(tableFixtures),
  ["a table outside a spreadsheet", { ...activityContentFixtures.fillTable, fields: purchases }],
  ["region", regionPractice],
] as const;

function namedFact(label: string, text: string) {
  return { label, value: { kind: "label", text } };
}

describe("what decides the right answer, in a review", () => {
  it.each(activities)("reads differently once another answer is right: %s", (_, content) => {
    expect(findHidden(content as unknown as JsonObject)).toStrictEqual([]);
  });

  it.each(activities)(
    "reads differently once two parts trade what they go by and another answer is right: %s",
    (_, content) => {
      const activity = content as unknown as JsonObject;
      const hidden = listTrades(activity).filter(({ traded }) => read(traded) === read(activity));

      expect(hidden.map(({ path }) => path)).toStrictEqual([]);
    },
  );

  it("is told in the words a learner reads", () => {
    const { categorize, fillTable, findError, matchPairs, processOrder } = activityContentFixtures;

    expect(sayAdded(categorize)).toContain("Burning wood → New substance");
    expect(sayAdded(findError)).toContain("✓ 2. Down 20%: 120 × 0.8 = 100");

    expect(sayAdded(fillTable).filter((line) => line.startsWith("✓"))).toStrictEqual([
      "✓ Item → Mercado",
      "✓ Valor (R$) → 47 R$",
      "✓ Item → Farmácia",
      "✓ Valor (R$) → 23 R$",
    ]);

    expect(sayAdded(matchPairs)).toContain("embarazada → pregnant");
    expect(sayAdded(processOrder)).toContain("1. Chlorophyll absorbs sunlight");
  });

  it("tells what a table's button says from the label beside it", () => {
    const { fillTable } = activityContentFixtures;
    const { chips, source } = fillTable.fields;

    const withRooms = (first: object, second: object) => ({
      ...fillTable,
      fields: {
        ...fillTable.fields,
        source: {
          ...source,
          facts: source.facts.map((fact) => ({
            ...fact,
            ...(fact.id === chips[1]?.fact && first),
            ...(fact.id === chips[5]?.fact && second),
          })),
        },
      },
    });

    const [whole, split] = [namedFact("", "Room 101"), namedFact("Room", "101")];
    const lines = sayAdded(withRooms(whole, split));

    expect(lines).toContain("✓ Item → 101");
    expect(lines).not.toStrictEqual(sayAdded(withRooms(split, whole)));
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
