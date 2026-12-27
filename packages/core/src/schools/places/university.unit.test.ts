import { describe, expect, it } from "vitest";
import { PLACE_FILES } from "./files";
import { findPlace } from "./find-place";
import { isForGrownUps } from "./grown-ups";
import { openYear } from "./open-year";
import { startUniversity } from "./university";

/** A country nobody prepared, and every one somebody did. */
const CODES = ["FR", ...PLACE_FILES.map(({ code }) => code).filter((code) => code !== "default")];

describe("a university or a college", () => {
  it.each(CODES)("opens its year in %s with none of what's for children", (code) => {
    const official = findPlace({ code });
    const changes = startUniversity(official);
    const opened = openYear({ changes, code, year: 2027 });

    if (!opened.ok) {
      throw new Error(JSON.stringify(opened));
    }

    const { rules } = opened;

    expect(isForGrownUps(rules)).toBe(true);
    expect(isForGrownUps(official)).toBe(false);
    expect(rules).toMatchObject({ curricula: [], minimums: [], subjects: [] });
    expect(rules.terms).toHaveLength(2);
    expect(rules.attendance).toMatchObject({ minimums: [], taken: [{ every: "lesson" }] });
    expect(rules.scales).toMatchObject([{ kind: "number" }]);
  });

  it("marks as its country's oldest students are marked", () => {
    const { scales } = startUniversity(findPlace({ code: "BR" }));

    expect(scales).toMatchObject([{ max: 10, min: 0 }]);
  });

  it("gives a school of children no way around its law", () => {
    const { stages } = findPlace({ code: "BR" });

    // Its own grades, one of them said to be for grown-ups.
    const older = stages.map((stage) => ({
      ...stage,
      grades: stage.grades.map((grade) => ({ ...grade, age: 18 })),
    }));

    expect(openYear({ changes: { stages: older }, code: "BR", year: 2027 }).ok).toBe(false);
  });
});
