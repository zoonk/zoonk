import { describe, expect, it } from "vitest";
import { linkSituationSteps } from "../steps/situation-steps";
import { goldenSituations } from "./situation-fixtures";
import { readWrittenSimulation, reopenSimulation } from "./written-simulation";

const written = JSON.stringify(goldenSituations.parcelamento);

describe(readWrittenSimulation, () => {
  it("plays a written situation's run, and reopens the same situation as its way back and twist", () => {
    expect(readWrittenSimulation(written)).toMatchObject({
      content: { screen: { kind: "run" }, situation: { id: "parcelamento" } },
      ok: true,
    });

    const wayBack = reopenSimulation(written, { kind: "wayBack" }) ?? "";
    const twist = reopenSimulation(wayBack, { kind: "twist", twist: "twelve" }) ?? "";

    expect(readWrittenSimulation(twist)).toMatchObject({
      content: { screen: { kind: "twist", twist: "twelve" }, situation: { id: "parcelamento" } },
      ok: true,
    });
  });

  it("refuses a situation whose tempting path never reaches the loss it teaches", () => {
    const situation = structuredClone(goldenSituations.parcelamento);
    situation.paths.tempting = situation.paths.sound;

    const read = readWrittenSimulation(JSON.stringify(situation));

    expect(read.ok).toBe(false);
    expect(read.ok ? [] : read.problems.join(" ")).toContain("paths.tempting");
  });

  it("keeps each screen's situation when it links a lesson's acting steps", () => {
    const read = readWrittenSimulation(written);

    if (!read.ok) {
      throw new Error(read.problems.join(" "));
    }

    const converted = {
      content: read.content,
      kind: "simulation" as const,
      mathItem: null,
      ok: true as const,
    };

    const decision = {
      activityTemplate: "simulation",
      brief: "",
      kind: "decision" as const,
      skills: [0],
      visual: null,
      visualKind: "template" as const,
    };

    const [linked] = linkSituationSteps({
      screens: [converted],
      spec: {
        canDo: "",
        description: "",
        estimatedMinutes: 2,
        screens: [decision],
        skills: [],
        title: "",
      },
    });

    expect(linked).toStrictEqual(converted);
  });
});
