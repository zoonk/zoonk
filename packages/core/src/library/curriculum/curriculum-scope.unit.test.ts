import { describe, expect, it } from "vitest";
import { keepMaterialPrivate } from "./curriculum-scope";

describe(keepMaterialPrivate, () => {
  it("makes a goal's curriculum private when its material linked after the scope was decided", () => {
    const goal = {
      audience: "practitioner" as const,
      contentCountry: null,
      examBlueprintId: null,
      id: "goal",
      kind: "learn" as const,
      language: "pt",
      prompt: "Biologia celular para a prova de sexta",
      targetLanguage: null,
      title: "Biologia celular",
      userId: "learner",
    };

    expect(
      keepMaterialPrivate({
        inputs: { goal, hasMaterial: true },
        scope: {
          generalGoal: "Biologia celular",
          language: "pt",
          ownerId: null,
          targetLanguage: null,
          teamId: null,
        },
      }),
    ).toStrictEqual({
      audience: "practitioner",
      country: null,
      generalGoal: null,
      language: "pt",
      ownerId: "learner",
      targetLanguage: null,
      teamId: null,
    });
  });
});
