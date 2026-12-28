import { describe, expect, it } from "vitest";
import { type BandPlan, getBandTier, toBandAnchors, toOutlineParams } from "./band-outline";

const SKILL = {
  area: "Mathematics",
  description: "Compare rates.",
  id: "rates",
  key: "rates",
  name: "Rates",
};

const PLAN: BandPlan = {
  country: null,
  courseTitle: "Quantitative reasoning",
  extensions: [],
  level: "beginner",
  material: null,
  nextPosition: 0,
  otherChapterTitles: [],
  product: undefined,
  skills: [SKILL],
  taughtElsewhere: [],
  withoutTools: false,
  writesWholeBand: true,
};

describe(getBandTier, () => {
  it("pays for priority for the band the learner is waiting on, even in a background run", () => {
    expect(getBandTier({ background: true, plan: PLAN, waitedSkillId: SKILL.id })).toBe("priority");
  });

  it("uses standard for the upcoming band and flex for a later band", () => {
    expect(getBandTier({ plan: PLAN, waitedSkillId: "another-band" })).toBeUndefined();
    expect(getBandTier({ background: true, plan: PLAN })).toBe("flex");
  });
});

describe(toBandAnchors, () => {
  it("keeps the first chapter first even when the writer asks to put a new one before it", () => {
    expect(
      toBandAnchors({
        answers: new Map([[SKILL.key, { after: 0 }]]),
        chapters: [{ chapterId: "first" }, { chapterId: "second" }],
        keys: [SKILL.key],
      }),
    ).toStrictEqual({ [SKILL.key]: "first" });
  });
});

describe(toOutlineParams, () => {
  it("keeps a skill's exam subject out of the shared outline", () => {
    const scope = {
      generalGoal: null,
      language: "en",
      ownerId: null,
      targetLanguage: null,
      teamId: null,
    };

    const input = { plan: PLAN, scope, workflowRunId: "outline" };

    expect(
      toOutlineParams({
        ...input,
        scope: { ...scope, exams: [{ name: "Exam", style: "Multiple choice" }] },
      }).requiredSkills,
    ).toMatchObject([{ area: "Mathematics" }]);

    expect(toOutlineParams(input).requiredSkills).toMatchObject([{ area: null }]);
  });
});
