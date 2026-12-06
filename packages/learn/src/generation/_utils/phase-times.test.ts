import { describe, expect, it } from "vitest";
import { type GenerationKind, getGenerationKind } from "../generation-kinds";
import { type GenerationRun } from "../generation-run";
import { getPhaseProgress } from "./phase-progress";
import { getPhaseTimes } from "./phase-times";

function timesOf(
  run: Pick<GenerationRun, "stepTimes" | "steps">,
  kind: GenerationKind = "curriculum",
) {
  const definition = getGenerationKind(kind);

  const { phases } = getPhaseProgress({
    definition,
    run: { failure: null, status: "following", ...run },
  });

  return getPhaseTimes({ definition, phases, stepTimes: run.stepTimes ?? {} });
}

describe(getPhaseTimes, () => {
  it("times finished phases from their steps and the running one from when the wait reached it", () => {
    expect(
      timesOf({
        stepTimes: {
          buildSkillGraph: { started: 9000 },
          understandGoal: { completed: 8500, started: 1000 },
        },
        steps: { buildSkillGraph: "started", understandGoal: "completed" },
      }),
    ).toStrictEqual([
      { endedAt: 8500, startedAt: 1000 },
      { endedAt: null, startedAt: 8500 },
      { endedAt: null, startedAt: null },
    ]);
  });

  it("times a lesson's marking and drawing from when writing ended, each to its own finish", () => {
    expect(
      timesOf(
        {
          stepTimes: {
            drawPictures: { completed: 70_000, started: 50_000 },
            markLesson: { started: 50_000 },
            planLesson: { completed: 20_000, started: 1000 },
            writeLesson: { completed: 50_000, started: 20_000 },
          },
          steps: {
            drawPictures: "completed",
            markLesson: "started",
            planLesson: "completed",
            writeLesson: "completed",
          },
        },
        "lesson",
      ).slice(2),
    ).toStrictEqual([
      { endedAt: null, startedAt: 50_000 },
      { endedAt: 70_000, startedAt: 50_000 },
    ]);
  });

  it("ends a phase whose finish wasn't reported as the next one begins", () => {
    expect(
      timesOf({
        stepTimes: { buildSkillGraph: { started: 9000 }, understandGoal: { started: 1000 } },
        steps: { buildSkillGraph: "started", understandGoal: "started" },
      })[0],
    ).toStrictEqual({ endedAt: 9000, startedAt: 1000 });
  });

  it("times a finished phase over the whole time it was the running one", () => {
    expect(
      timesOf({
        stepTimes: {
          buildSkillGraph: { completed: 30_000, started: 2000 },
          createPlan: { completed: 54_000 },
          saveSkills: { started: 41_000 },
          understandGoal: { started: 1000 },
        },
        steps: {
          buildSkillGraph: "completed",
          createPlan: "completed",
          saveSkills: "started",
          understandGoal: "started",
        },
      }),
    ).toStrictEqual([
      { endedAt: 2000, startedAt: 1000 },
      { endedAt: 30_000, startedAt: 2000 },
      { endedAt: 54_000, startedAt: 30_000 },
    ]);
  });
});
