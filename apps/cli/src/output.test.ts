import { describe, expect, it } from "vitest";
import { EXIT_CODES } from "./errors.ts";
import { shapeOutput } from "./output.ts";

const MODELS = {
  models: [
    { fields: [{ name: "id" }], name: "Goal", relations: ["plan"] },
    { fields: [{ name: "goalId" }], name: "Plan", relations: ["goal"] },
    {
      fields: [{ name: "title" }],
      fixable: [{ fields: ["title"], operation: "set", rules: "Public lessons only." }],
      name: "Lesson",
      relations: [],
    },
  ],
};

describe(shapeOutput, () => {
  it("lists model names and the fixable ones, or the named models' fields", () => {
    expect(shapeOutput({ body: MODELS, shape: { kind: "models", names: [] } })).toStrictEqual({
      fixable: ["Lesson"],
      models: ["Goal", "Plan", "Lesson"],
    });

    expect(shapeOutput({ body: MODELS, shape: { kind: "models", names: ["Plan"] } })).toStrictEqual(
      { models: [MODELS.models[1]] },
    );
  });

  it("rejects a model the answer doesn't have", () => {
    expect(() => shapeOutput({ body: MODELS, shape: { kind: "models", names: ["Gaol"] } })).toThrow(
      expect.objectContaining({ exitCode: EXIT_CODES.usage }),
    );
  });
});
