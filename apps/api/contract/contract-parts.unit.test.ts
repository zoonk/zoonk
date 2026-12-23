import { describe, expect, it } from "vitest";
import { withoutDeprecated } from "./contract-parts.mts";

function answer(name: string) {
  return {
    "200": {
      content: { "application/json": { schema: { $ref: `#/components/schemas/${name}` } } },
    },
  };
}

const contract = {
  components: {
    schemas: {
      Goal: {
        properties: {
          id: { type: "string" },
          minutes: { allOf: [{ $ref: "#/components/schemas/Minutes" }], deprecated: true },
          place: { $ref: "#/components/schemas/Place" },
        },
        required: ["id", "minutes", "place"],
        type: "object",
      },
      Minutes: { type: "integer" },
      OldPlan: { properties: { place: { $ref: "#/components/schemas/Place" } }, type: "object" },
      Place: { type: "string" },
      Registered: { type: "string" },
    },
  },
  paths: {
    "/goal": { get: { operationId: "getGoal", responses: answer("Goal") } },
    "/old-plan": {
      get: { deprecated: true, operationId: "getOldPlan", responses: answer("OldPlan") },
    },
  },
};

describe("The contract an app is built from", () => {
  it("never shows the fields, operations and schemas kept only for older builds", () => {
    const read = withoutDeprecated(contract);

    expect(read).toMatchObject({
      components: { schemas: { Goal: { required: ["id", "place"] } } },
    });

    expect(JSON.stringify(read)).not.toMatch(/minutes|OldPlan|old-plan|Minutes|deprecated/u);
    expect(JSON.stringify(read)).toMatch(/"Place":.*"Registered":/u);
    expect(JSON.stringify(contract)).toContain("minutes");
  });
});
