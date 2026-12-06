import { describe, expect, it } from "vitest";
import { getCourseLevelNames } from "./course-level-names";

describe(getCourseLevelNames, () => {
  it("names a professionals' course's first band its essentials, never a beginner's", () => {
    expect(getCourseLevelNames("pt").beginner).toBe("Iniciante");
    expect(getCourseLevelNames("pt", "practitioner").beginner).toBe("Fundamentos");
    expect(getCourseLevelNames("en", "practitioner")).not.toHaveProperty("essentials");
  });
});
