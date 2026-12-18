import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { validateExploreActivity } from "../../library/activities/validate-activity";
import { describeFigureAtStart } from "./figure-at-start";

describe(describeFigureAtStart, () => {
  it("reads a drawing at its sliders' start, with the numbers a checker compares to the screen", () => {
    const { fields } = engineModeFixtures.formulaModel.shapes;
    const checked = validateExploreActivity({ fields, template: "formulaModel" });

    if (!checked.ok) {
      throw new Error("The fixture should validate");
    }

    const text = describeFigureAtStart(checked.content);

    expect(text).toContain("starts at 0 °");
    expect(text).toContain("ellipse: x 160, y 100, rx 65, ry 65: The two outlines form one ring.");
  });
});
