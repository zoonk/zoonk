import { describe, expect, it } from "vitest";
import { getGoalTutorAppNames } from "./goal-tutor-app-names";

describe(getGoalTutorAppNames, () => {
  it("gives the names of the learner's language alone", () => {
    const names = getGoalTutorAppNames("pt");

    expect(names).toContain('"O Pegadinha"');
    expect(names).not.toContain("the Trickster");
    expect(names).not.toContain("{{");
  });
});
