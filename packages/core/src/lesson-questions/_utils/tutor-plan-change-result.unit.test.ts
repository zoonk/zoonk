import { describe, expect, it } from "vitest";
import { type PlanChangeView } from "../../plans/plan-view-contract";
import { toPlanChangeModelResult } from "./tutor-plan-change-result";

const CHANGE: PlanChangeView = {
  canApply: true,
  canUndo: false,
  createdAt: "2026-10-08T12:00:00.000Z",
  effect: { lessonsAdded: 4, lessonsRemoved: 2, topics: ["Genética"] },
  examDocument: "notice",
  id: "019c9bd7-bf11-73cb-9cc8-fe371298190d",
  kind: "edited",
  lessonsKnown: 0,
  officialDate: null,
  operations: [
    {
      areas: ["Ciências da Natureza", "Língua Inglesa"],
      kind: "focusAreas",
      parts: [{ area: "Ciências da Natureza", name: "Biologia", skillIds: ["skill"] }],
    },
  ],
  quote: "quote",
  reason: null,
  source: "planEdit",
  status: "proposed",
};

function propose(effect: PlanChangeView["effect"]) {
  return toPlanChangeModelResult({
    cautions: [],
    change: { ...CHANGE, effect },
    entries: [{ kind: "focusAreas", result: "included" }],
    replaced: [],
    status: "proposed",
  });
}

describe(toPlanChangeModelResult, () => {
  it("tells the buddy what the change does as the card says it, never the asked-for intent", () => {
    expect(propose(CHANGE.effect)).toStrictEqual({
      cautions: [],
      changes: "more depth for Biologia, Língua Inglesa",
      effect: { lessonCount: { count: 2, kind: "more" }, topics: ["Genética"] },
      entries: [{ kind: "focusAreas", result: "included" }],
      officialExamDate: null,
      status: "proposed",
    });
  });

  it("gives one net lesson count, never the lessons added and removed", () => {
    const result = propose({ lessonsAdded: 22, lessonsRemoved: 45, topics: [] });

    expect(result).toMatchObject({ effect: { lessonCount: { count: 23, kind: "fewer" } } });
    expect(result).not.toHaveProperty("effect.lessonsAdded");
    expect(result).not.toHaveProperty("effect.lessonsRemoved");
  });

  it("gives no lesson count when the plan keeps as many lessons", () => {
    expect(propose({ lessonsAdded: 3, lessonsRemoved: 3, topics: [] })).not.toHaveProperty(
      "effect.lessonCount",
    );
  });
});
