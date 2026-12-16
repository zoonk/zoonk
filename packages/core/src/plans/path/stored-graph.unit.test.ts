import { describe, expect, it } from "vitest";
import { parsePlanGraph } from "./plan-state";
import { toStoredGraph } from "./stored-graph";

const PHASES = [
  { milestone: null, name: "Basics" },
  { milestone: null, name: "Going deeper" },
];

function skill(skillId: string, place: { phase?: number; round?: number }) {
  return { area: "Physics", lessons: 2, name: skillId, skillId, weight: null, ...place };
}

function graphOf(place: (round: number) => { phase?: number; round?: number }) {
  return {
    extraSkills: [skill("extra", place(1))],
    optionSkills: [{ ...skill("option", place(1)), after: "first" }],
    phases: PHASES,
    skills: [skill("first", place(0)), skill("later", place(1))],
  };
}

describe(parsePlanGraph, () => {
  it("reads a graph saved with only a phase like one saved with both", () => {
    const before = parsePlanGraph(graphOf((phase) => ({ phase })));
    const after = parsePlanGraph(graphOf((round) => ({ phase: round, round })));

    expect(before).toStrictEqual(after);
    expect(after).toStrictEqual(graphOf((round) => ({ round })));
  });
});

describe(toStoredGraph, () => {
  it("keeps the phase an earlier release needs on every skill", () => {
    const read = parsePlanGraph(graphOf((round) => ({ round })));

    expect(toStoredGraph(read)).toStrictEqual(graphOf((round) => ({ phase: round, round })));
  });
});
