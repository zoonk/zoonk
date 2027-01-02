import { describe, expect, it } from "vitest";
import { PLACE_FILES } from "./files";
import { findPlace } from "./find-place";
import { openYear } from "./open-year";

const EVERY_STAGE = PLACE_FILES.flatMap(({ code }) =>
  findPlace({ code }).stages.flatMap((stage) => [
    { code, name: stage.key, stages: [stage] },
    {
      code,
      name: `${stage.key}, first grade`,
      stages: [{ ...stage, grades: stage.grades.slice(0, 1) }],
    },
  ]),
);

describe("a school that teaches only some grades", () => {
  it.each(EVERY_STAGE)("opens its year in $code with $name alone", ({ code, stages }) => {
    const opened = openYear({ changes: { stages }, code, year: 2027 });

    expect(opened).toMatchObject({ ok: true, rules: { stages } });
  });

  it("keeps each rule its grades have, and none of the others", () => {
    const { stages } = findPlace({ code: "BR" });
    const whole = openYear({ code: "BR", year: 2027 });

    const middle = openYear({
      changes: { stages: stages.filter(({ key }) => key === "anos-finais") },
      code: "BR",
      year: 2027,
    });

    if (!whole.ok || !middle.ok) {
      throw new Error("Both open");
    }

    expect(middle.rules.attendance.minimums).toStrictEqual([
      expect.objectContaining({ for: ["anos-finais"], share: 0.75 }),
    ]);

    expect(middle.rules.subjects.length).toBeLessThan(whole.rules.subjects.length);
    expect(JSON.stringify(middle.rules)).not.toContain('"medio"');
  });
});
