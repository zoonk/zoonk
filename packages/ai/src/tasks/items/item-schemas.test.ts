import { describe, expect, it } from "vitest";
import { z } from "zod";
import { VISUAL_FAMILIES } from "../visuals/visual-schema";
import {
  UNDRAWN_ITEM_SCHEMAS,
  drawingRequestsSchema,
  drawnItemSchemas,
  groupDrawingRequests,
} from "./item-schemas";

/** Anthropic refuses a schema with more than 16 union fields, and one with every kind of drawing. */
const MAX_UNIONS = 16;

/** Every object in a JSON schema, the schema itself included. */
function listNodes(node: unknown): Record<string, unknown>[] {
  if (!node || typeof node !== "object") {
    return [];
  }

  const children = Object.values(node).flatMap((child) => listNodes(child));
  return Array.isArray(node) ? children : [node as Record<string, unknown>, ...children];
}

function readKind(node: Record<string, unknown>): string[] {
  const kind = z
    .object({ properties: z.object({ kind: z.object({ const: z.string() }) }) })
    .safeParse(node);

  return kind.success ? [kind.data.properties.kind.const] : [];
}

function describeSchema(schema: z.ZodType) {
  const nodes = listNodes(z.toJSONSchema(schema));

  return {
    kinds: [...new Set(nodes.flatMap((node) => readKind(node)))],
    unions: nodes.filter((node) => node.anyOf || Array.isArray(node.type)).length,
  };
}

describe("item writer schemas", () => {
  it("send no drawing with a first call's questions", () => {
    for (const schema of Object.values(UNDRAWN_ITEM_SCHEMAS)) {
      const { kinds, unions } = describeSchema(
        z.object({ drawings: drawingRequestsSchema, items: z.array(schema) }),
      );

      expect(kinds).toStrictEqual([]);
      expect(unions).toBeLessThanOrEqual(MAX_UNIONS);
    }
  });

  it("send one family of drawing with a drawn question, with or without a table", () => {
    for (const family of VISUAL_FAMILIES) {
      for (const data of [false, true]) {
        for (const schema of Object.values(drawnItemSchemas({ data, family }))) {
          const { kinds, unions } = describeSchema(z.object({ items: z.array(schema) }));

          expect(kinds).toStrictEqual([family]);
          expect(unions).toBeLessThanOrEqual(MAX_UNIONS);
        }
      }
    }
  });
});

describe(groupDrawingRequests, () => {
  it("gives each family one call with its readings in the order asked", () => {
    expect(
      groupDrawingRequests([
        { kind: "plot", reading: "A" },
        { kind: "chart", reading: "B" },
        { kind: "plot", reading: "C" },
      ]),
    ).toStrictEqual([
      { family: "chart", readings: ["B"] },
      { family: "plot", readings: ["A", "C"] },
    ]);
  });
});
