import { type AiSettings } from "@zoonk/core/schools/ai/ai-settings";
import { describe, expect, it } from "vitest";
import { groupGrades } from "./ai-grade-groups";

type Stage = AiSettings["stages"][number];
type Grade = Stage["grades"][number];

const grade = (key: string, over: Partial<Grade> = {}): Grade => ({
  help: "off",
  key,
  listens: "on",
  most: "on",
  name: { en: key },
  ...over,
});

const stage = (key: string, grades: Grade[]): Stage => ({ grades, key, name: { en: key } });

describe(groupGrades, () => {
  it("joins neighbors that are the same and never two stages or two limits", () => {
    const stages = [
      stage("elementary", [grade("1"), grade("2"), grade("3", { help: "on" }), grade("4")]),
      stage("middle", [grade("5"), grade("6", { most: "with-teacher" })]),
    ];

    expect(groupGrades({ stages }).map((group) => group.map(({ key }) => key))).toStrictEqual([
      ["1", "2"],
      ["3"],
      ["4"],
      ["5"],
      ["6"],
    ]);
  });
});
