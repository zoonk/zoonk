import { describe, expect, it } from "vitest";
import { toDayBlockView } from "./day-block-view";

function block(kind: "learn" | "practice", skillIds: string[]) {
  return {
    brainPower: 0,
    canDo: "Read a ferritin result",
    estimatedMinutes: 4,
    kind,
    lessonId: kind === "learn" ? "lesson-1" : null,
    payload: { skillIds },
    position: 0,
    status: "pending" as const,
  };
}

const goalConnections = new Map([
  ["tsat", "Saturation catches what ferritin hides."],
  ["ferritin", "Ferritin tells iron deficiency apart."],
]);

function view(input: ReturnType<typeof block>) {
  return toDayBlockView({
    answeredItemIds: new Set(),
    block: input,
    blocks: [input],
    goalConnections,
    goalKind: "learn",
  });
}

describe("a narrow goal's sentence on a day's block", () => {
  it("is the first of the lesson's skills that has one", () => {
    expect(view(block("learn", ["other", "ferritin", "tsat"])).goalConnection).toBe(
      "Ferritin tells iron deficiency apart.",
    );
  });

  it("is on lessons only, and null where the goal has none", () => {
    expect(view(block("practice", ["ferritin"])).goalConnection).toBeNull();
    expect(view(block("learn", ["other"])).goalConnection).toBeNull();
  });
});
