import { describe, expect, it } from "vitest";
import { readContentFixEffects } from "./contract";

describe(readContentFixEffects, () => {
  const effects = [{ kind: "existingPlanGraphsKept" }];

  it("updates the disclosure for a saved exam graph fix", () => {
    expect(readContentFixEffects({ effects, unit: "examSkillGraph" })).toStrictEqual([
      { kind: "activeExamPlansMayChange" },
    ]);
  });

  it("keeps the same effect for a saved language graph fix", () => {
    expect(readContentFixEffects({ effects, unit: "languageSkillGraph" })).toStrictEqual(effects);
  });
});
