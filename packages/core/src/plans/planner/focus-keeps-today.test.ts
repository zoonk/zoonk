import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { checkSteeringKeepsToday } from "../_test-utils/rules/steering-rules";
import { type PlanOperation } from "../plan-contract";
import { type BuildPlanInput, buildPlan } from "./build-plan";
import { toIsoDate } from "./plan-calendar";
import { type PlannedItem } from "./plan-items";
import { applyPlanOperations } from "./plan-operations";
import { type PlanGraph, parsePlanSettings } from "./plan-state";

const TODAY = new Date("2026-10-12T00:00:00Z");

const graph: PlanGraph = {
  phases: [
    { milestone: null, name: "Base" },
    { milestone: null, name: "Aprofundamento" },
  ],
  skills: [
    ...["Natureza", "Humanas", "Matemática"].flatMap((area) =>
      [0, 1].map((phase) => ({
        area,
        lessons: 6,
        name: `${area} ${phase}`,
        phase,
        skillId: `${area}-${phase}`,
        weight: 3,
      })),
    ),
    ...[0, 1].map((phase) => ({
      area: "Redação",
      lessons: 4,
      name: `Redação ${phase}`,
      outcome: true,
      phase,
      skillId: `Redação-${phase}`,
      weight: 4,
    })),
  ],
};

const lessons = graph.skills.flatMap((skill) =>
  Array.from({ length: skill.lessons }, (_, index) => ({
    chapterId: `chapter-${skill.skillId}`,
    lessonId: `${skill.skillId}-${index}`,
    minutes: 4,
    skillIds: [skill.skillId],
    title: `${skill.name} ${index}`,
  })),
);

function toSaved(items: readonly PlannedItem[]) {
  return items.map((item, position) => ({ ...item, id: `item-${position}`, position }));
}

function steer({
  minutes,
  operations,
  unwritten = [],
}: {
  minutes: number;
  operations: PlanOperation[];
  unwritten?: string[];
}) {
  const targetDate = new Date(TODAY.getTime() + 35 * MS_PER_DAY);
  const settings = parsePlanSettings({ startDate: toIsoDate(TODAY) });

  const input: BuildPlanInput = {
    goal: { dailyMinutes: minutes, kind: "exam", targetDate },
    graph,
    items: [],
    lessons: lessons.filter((lesson) => !lesson.skillIds.some((id) => unwritten.includes(id))),
    mockMinutes: 180,
    mode: "forced",
    paceFactor: 1,
    prerequisites: new Map([["Redação-1", ["Redação-0"]]]),
    readiness: new Map(),
    settings,
    today: TODAY,
  };

  const shown = toSaved(buildPlan(input).items);

  const applied = applyPlanOperations({
    goalKind: "exam",
    operations,
    state: { goal: { dailyMinutes: minutes, targetDate: toIsoDate(targetDate) }, graph, settings },
    today: TODAY,
  });

  if (!("state" in applied)) {
    throw new Error("The change doesn't apply.");
  }

  const { state } = applied;

  const changed = {
    ...input,
    carryOver: {
      lessonIds: [],
      todayExceptAreas: operations.flatMap((operation) =>
        operation.kind === "reduceAreas" ? operation.areas : [],
      ),
    },
    items: shown,
    settings: state.settings,
  };

  const plan = { goal: input.goal, graph, settings: state.settings };

  return checkSteeringKeepsToday({
    after: { ...plan, items: buildPlan(changed).items, phases: [] },
    before: { ...plan, items: shown, phases: [] },
    event: { kind: "learnerChange", operations },
    today: TODAY,
    todayShown: true,
  });
}

describe("a change of focus while today is shown", () => {
  it.each([
    [15, [{ areas: ["Natureza"], kind: "reduceAreas" }]],
    [15, [{ areas: ["Redação"], kind: "reduceAreas" }]],
    [
      15,
      [
        { areas: ["Humanas"], kind: "focusAreas" },
        { areas: ["Natureza"], kind: "reduceAreas" },
      ],
    ],
    [30, [{ areas: ["Matemática"], kind: "focusAreas" }]],
  ] satisfies [number, PlanOperation[]][])(
    "keeps today's lessons and brings in only focused ones, at %i minutes",
    (minutes, operations) => {
      expect(steer({ minutes, operations })).toStrictEqual([]);
    },
  );

  it("keeps a stand-in due today in its place", () => {
    expect(
      steer({
        minutes: 20,
        operations: [{ areas: ["Matemática"], kind: "focusAreas" }],
        unwritten: ["Humanas-0", "Natureza-0"],
      }),
    ).toStrictEqual([]);
  });
});
