import { describe, expect, it } from "vitest";
import { type GenerationKind, getGenerationKind } from "../generation-kinds";
import { type GenerationRun } from "../generation-run";
import { getPhaseProgress } from "./phase-progress";

function progressOf(kind: GenerationKind, run: Partial<GenerationRun>) {
  return getPhaseProgress({
    definition: getGenerationKind(kind),
    run: { failure: null, status: "following", steps: {}, ...run },
  });
}

function statusesOf(kind: GenerationKind, run: Partial<GenerationRun>) {
  return progressOf(kind, run).phases.map((phase) => `${phase.id}:${phase.status}`);
}

describe(getPhaseProgress, () => {
  it("treats the phases before a later reported step as done", () => {
    expect(
      statusesOf("curriculum", { steps: { saveSkills: "started", understandGoal: "started" } }),
    ).toStrictEqual(["goal:completed", "skills:completed", "plan:active"]);
  });

  it("moves to the next phase once every step of the running one finished", () => {
    expect(statusesOf("curriculum", { steps: { understandGoal: "completed" } })).toStrictEqual([
      "goal:completed",
      "skills:active",
      "plan:pending",
    ]);
  });

  it("is done once the step that ends the wait finished, although the run goes on", () => {
    const result = progressOf("curriculum", {
      steps: { createPlan: "completed", saveSkills: "started" },
    });

    expect(result.phases.every((phase) => phase.status === "completed")).toBe(true);
    expect(result.progress).toBe(100);
    expect(result.activeMs).toBeNull();
  });

  it("keeps the wait open when the last step finished but its result is not ready", () => {
    const steps = { readGoal: "completed" } as const;

    expect(progressOf("understanding", { steps }).progress).toBeLessThan(100);

    expect(
      progressOf("understanding", { steps: { ...steps, understandingReady: "started" } }).progress,
    ).toBe(100);
  });

  it("shows only what's going on of the phases that can run together", () => {
    const steps = { planLesson: "completed", writeLesson: "started" } as const;

    expect(statusesOf("lesson", { steps })).toStrictEqual([
      "plan:completed",
      "draw:pending",
      "write:active",
    ]);

    expect(statusesOf("lesson", { steps: { ...steps, drawPictures: "completed" } })).toStrictEqual([
      "plan:completed",
      "draw:completed",
      "write:active",
    ]);
  });

  it("marks where a failed run stopped", () => {
    expect(
      statusesOf("explanation", {
        failure: "generation",
        status: "failed",
        steps: { findExplanation: "started" },
      }),
    ).toStrictEqual(["read:completed", "find:failed", "write:pending"]);
  });

  it("keeps the running phase as it was when only the connection dropped", () => {
    expect(
      statusesOf("lesson", {
        failure: "connection",
        status: "failed",
        steps: { planLesson: "started" },
      }),
    ).toStrictEqual(["plan:active", "draw:pending", "write:pending"]);
  });

  it("starts the running stage when its first step started, on this device's clock", () => {
    const run = {
      clockOffsetMs: 500,
      stepTimes: {
        buildSkillGraph: { started: 2000 },
        understandGoal: { completed: 1900, started: 1000 },
      },
      steps: { buildSkillGraph: "started", understandGoal: "completed" } as const,
    };

    expect(progressOf("curriculum", run).activeSince).toBe(2500);
    expect(progressOf("curriculum", { status: "waiting" }).activeSince).toBeNull();
  });
});
