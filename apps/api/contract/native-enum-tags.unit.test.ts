import { describe, expect, it } from "vitest";
import { prepareNativeEnums } from "./native-enum-tags.mts";

function variant(kind: string) {
  return {
    additionalProperties: false,
    properties: { kind: { enum: [kind], type: "string" }, title: { type: "string" } },
    required: ["kind", "title"],
    type: "object",
  };
}

function documentWithVariants(kinds: string[]) {
  return {
    components: {
      schemas: {
        Mission: { oneOf: kinds.map((kind) => variant(kind)) },
        MissionInput: variant("buddy"),
      },
    },
    paths: {
      "/mission": {
        post: {
          operationId: "visitMission",
          requestBody: {
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/MissionInput" } },
            },
          },
          responses: {
            "200": {
              content: { "application/json": { schema: { $ref: "#/components/schemas/Mission" } } },
            },
          },
        },
      },
    },
  };
}

describe("native OpenAPI projection", () => {
  it("opens only Apple response objects and preserves their required fields and closed tags", () => {
    const apple = documentWithVariants(["buddy", "review"]);
    const android = documentWithVariants(["buddy", "review"]);

    prepareNativeEnums(apple, "apple");
    prepareNativeEnums(android, "android");

    expect(apple.components.schemas).toHaveProperty("MissionBuddy.required", ["kind", "title"]);
    expect(apple.components.schemas).toHaveProperty("MissionBuddy.properties.kind.enum", ["buddy"]);
    expect(apple.components.schemas).not.toHaveProperty("MissionBuddy.additionalProperties");
    expect(apple.components.schemas.MissionInput.additionalProperties).toBe(false);
    expect(android.components.schemas).toHaveProperty("MissionBuddy.additionalProperties", false);
  });

  it.each(["apple", "android"] as const)(
    "keeps %s union branch names through additions and reordering",
    (platform) => {
      const original = documentWithVariants(["buddy", "review"]);
      const edited = documentWithVariants(["review", "practice", "buddy"]);

      prepareNativeEnums(original, platform);
      prepareNativeEnums(edited, platform);

      expect(original.components.schemas.Mission.oneOf).toStrictEqual([
        { $ref: "#/components/schemas/MissionBuddy" },
        { $ref: "#/components/schemas/MissionReview" },
        { $ref: "#/components/schemas/MissionUnknown" },
      ]);

      expect(edited.components.schemas.Mission.oneOf).toStrictEqual([
        { $ref: "#/components/schemas/MissionReview" },
        { $ref: "#/components/schemas/MissionPractice" },
        { $ref: "#/components/schemas/MissionBuddy" },
        { $ref: "#/components/schemas/MissionUnknown" },
      ]);
    },
  );

  it.each(["anyOf", "oneOf"] as const)(
    "guards overlapping untagged %s response shapes",
    (keyword) => {
      const broad = {
        additionalProperties: false,
        properties: { id: { type: "string" } },
        required: ["id"],
        type: "object",
      };

      const narrow = {
        ...broad,
        properties: { ...broad.properties, title: { type: "string" } },
        required: ["id", "title"],
      };

      const document = {
        ...documentWithVariants([]),
        components: { schemas: { Mission: { [keyword]: [broad, narrow] } } },
      };

      expect(() => prepareNativeEnums(document, "apple")).toThrow(/overlapping response union/iu);
    },
  );
});
