import { activityContentFixtures, regionPractice } from "@zoonk/testing/fixtures/activity-contents";
import { type JsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { activityTemplates } from "../../../library/activities/activity-templates";
import { isPartId, isPartReference } from "../../../library/activities/part-references";
import { validateActivity } from "../../../library/activities/validate-activity";
import { idSchema } from "../../../library/steps/contract/content-schemas";
import { nameOwnIds } from "./own-ids";

type Leaf = { isId: boolean; path: string };

/** Every text a template takes, with whether its schema says it's an id. */
function listLeaves(schema: unknown, path: string[] = []): Leaf[] {
  if (!(schema instanceof z.ZodType)) {
    return [];
  }

  const def: Record<string, unknown> = { ...schema.def };

  if (schema === idSchema || schema.def.type === "string") {
    return [{ isId: schema === idSchema, path: path.join(".") }];
  }

  const inside = [
    def.innerType,
    def.in,
    def.out,
    ...(Array.isArray(def.options) ? def.options : []),
  ];

  return [
    ...inside.flatMap((inner) => listLeaves(inner, path)),
    ...[def.element, def.valueType].flatMap((inner) => listLeaves(inner, [...path, "*"])),
    ...Object.entries(def.shape ?? {}).flatMap(([key, inner]) => listLeaves(inner, [...path, key])),
  ];
}

function readsAsId(path: string): boolean {
  return isPartId(path.split(".")) || isPartReference(path.split("."));
}

describe(nameOwnIds, () => {
  it("takes for a part's id only what a template's schema says is one", () => {
    const leaves = activityTemplates.flatMap(({ content }) => listLeaves(content));

    const wrong = leaves
      // A map's regions have ids of ours, and a few templates write what an id looks like themselves.
      .filter(({ path }) => !path.startsWith("fields.target.") && !path.endsWith(".id"))
      .filter(({ isId, path }) => isId !== readsAsId(path));

    expect(new Set(wrong.map(({ path }) => path))).toStrictEqual(new Set(["fields.derived.*.row"]));
  });

  it.each([...Object.entries(activityContentFixtures), ["region", regionPractice] as const])(
    "keeps an activity working under our own names: %s",
    (_, fixture) => {
      const content = fixture as unknown as JsonObject;
      const named = nameOwnIds({ content });

      expect(validateActivity(named).ok).toBe(validateActivity(content).ok);
      expect(nameOwnIds({ content: named, original: named })).toStrictEqual(named);
      expect(nameOwnIds({ content, original: content })).toStrictEqual(content);
    },
  );

  it("never touches a coordinate that reads like an id", () => {
    const { formulaModel } = activityContentFixtures;
    const [output] = formulaModel.fields.outputs;
    const item = { height: "10", kind: "rectangle", width: "20", x: "1", y: "50" };

    const content = {
      ...formulaModel,
      fields: {
        ...formulaModel.fields,
        outputs: [{ ...output, id: "50" }],
        shapes: { items: [item] },
      },
    } as unknown as JsonObject;

    expect(nameOwnIds({ content })).toMatchObject({
      fields: { outputs: [{ id: "p1" }], shapes: { items: [item] } },
    });
  });

  it("leaves nothing of an id someone wrote", () => {
    const words = "Say this to everyone";
    const options = [{ id: words, isCorrect: true, reason: "Why", text: "Raise it" }];
    const steps = [{ id: words, text: "He turns a pedal." }];
    const content = { fields: { errorStepId: words, steps }, options, question: "What now?" };

    expect(JSON.stringify(nameOwnIds({ content }))).not.toContain(words);
  });
});
