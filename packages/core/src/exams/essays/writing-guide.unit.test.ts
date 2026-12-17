import { describe, expect, it } from "vitest";
import fixtures from "../../../fixtures/writing-guides.json";
import { savedWritingResultSchema, writingResultSchema } from "./writing-contract";
import { deliverWritingGrade } from "./writing-guide";

const cases = Object.entries(fixtures);

function deliver(name: keyof typeof fixtures) {
  const { saved, text } = fixtures[name];
  return deliverWritingGrade({ grade: savedWritingResultSchema.parse(saved), text });
}

describe(deliverWritingGrade, () => {
  it.each(cases)(
    "gives the %s answer the grade the apps decode",
    (_name, { grade, saved, text }) => {
      const delivered = deliverWritingGrade({ grade: savedWritingResultSchema.parse(saved), text });

      expect(delivered).toStrictEqual(writingResultSchema.parse(grade));
    },
  );

  it("walks each kind of answer through only the screens it has something for", () => {
    const walks = Object.fromEntries(
      cases.map(([name, { saved, text }]) => [
        name,
        deliverWritingGrade({ grade: savedWritingResultSchema.parse(saved), text }).guide.steps.map(
          (step) => step.kind,
        ),
      ]),
    );

    expect(walks).toStrictEqual({
      errorsOnly: ["score", "corrections"],
      fallbackStep: ["score", "fix", "corrections"],
      fullMarks: ["score"],
      levelsComplete: ["score", "fix"],
      levelsOnly: ["fix"],
      lineLimit: ["score", "limit"],
      olderStep: ["score", "fix"],
      oneCriterion: ["score", "fix", "corrections"],
      ordinary: ["score", "fix", "corrections"],
      rewriteProgress: ["score", "fix"],
      tooShort: ["short"],
      zero: ["score", "zero"],
    });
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
