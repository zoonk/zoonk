import { describe, expect, it } from "vitest";
import fixtures from "../../../fixtures/writing-guides.json";
import { savedWritingResultSchema, writingResultSchema } from "./writing-contract";
import { deliverWritingGrade } from "./writing-guide";

type Case = (typeof fixtures)[keyof typeof fixtures] & { previous?: unknown };

const cases: [string, Case][] = Object.entries(fixtures);

function deliverCase({ previous, saved, text }: Case) {
  return deliverWritingGrade({
    grade: savedWritingResultSchema.parse(saved),
    previous: previous ? savedWritingResultSchema.parse(previous) : null,
    text,
  });
}

function deliver(name: keyof typeof fixtures) {
  return deliverCase(fixtures[name]);
}

describe(deliverWritingGrade, () => {
  it.each(cases)("gives the %s answer the grade the apps decode", (_name, fixture) => {
    expect(deliverCase(fixture)).toStrictEqual(writingResultSchema.parse(fixture.grade));
  });

  it("marks a rewrite better only against the version before it, never from a saved mark", () => {
    expect(deliver("rewriteProgress").progress).toStrictEqual({ fixed: ["c5"], persists: ["c2"] });

    expect(fixtures.legacyProgress.saved.progress.fixed).toStrictEqual(["c5"]);
    expect(deliver("legacyProgress").progress).toBeNull();
  });

  it("says a step persists by the criterion delivered for the version before, older answers too", () => {
    const { saved, text } = fixtures.fallbackStep;
    const grade = savedWritingResultSchema.parse(saved);

    expect(grade.nextStep?.kind).toBeUndefined();

    expect(deliverWritingGrade({ grade, previous: grade, text }).progress).toStrictEqual({
      fixed: [],
      persists: ["c1"],
    });
  });

  it("reads a top award as nothing left to fix, though its band sits below the maximum", () => {
    const topBand = deliver("topBand");

    expect(topBand).toMatchObject({ nextStep: null, total: { high: 25, low: 21 } });

    expect(topBand.guide.steps).toStrictEqual([
      { comment: { criterionId: "essay", earned: true }, kind: "score" },
    ]);
  });

  it("opens on what a criterion with full marks earned, else on the comment the step works on", () => {
    expect(deliver("rewriteProgress").guide.steps[0]).toStrictEqual({
      comment: { criterionId: "c1", earned: true },
      kind: "score",
    });

    expect(deliver("ordinary").guide.steps[0]).toStrictEqual({
      comment: { criterionId: "c5", earned: false },
      kind: "score",
    });

    expect(deliver("zero").guide.steps[0]).toStrictEqual({ comment: null, kind: "score" });
  });

  it("never opens with the words the next step says", () => {
    const fallback = deliver("fallbackStep");

    expect(fallback.nextStep).toMatchObject({ criterionId: "c1", kind: "criterion", title: null });

    expect(fallback.nextStep?.text).toBe(
      fixtures.fallbackStep.saved.criteria.find(({ id }) => id === "c1")?.comment,
    );

    expect(fallback.guide.steps[0]).toStrictEqual({ comment: null, kind: "score" });

    const repeated = deliver("repeatedEarned");

    expect(repeated.nextStep?.text).toBe(fixtures.repeatedEarned.saved.criteria[0]?.comment);

    expect(repeated.guide.steps[0]).toStrictEqual({
      comment: { criterionId: "c3", earned: true },
      kind: "score",
    });
  });

  it("reads an older step: its kind set, no title, and no quote the text doesn't hold", () => {
    expect(deliver("olderStep").nextStep).toMatchObject({
      criterionId: "c2",
      kind: "criterion",
      quote: null,
      title: null,
    });
  });
});
