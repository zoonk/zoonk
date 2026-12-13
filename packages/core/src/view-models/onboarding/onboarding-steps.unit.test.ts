import { describe, expect, it } from "vitest";
import {
  getMissingQuestions,
  getPathOnboardingSteps,
  isGoalPathSetupLeft,
} from "./onboarding-steps";

const NEW_PROFILE = { hasBuddy: false, hasEarlierGoals: false };

const SET_UP_PROFILE = { hasBuddy: false, hasEarlierGoals: true };

function examSteps(details: Record<string, unknown>) {
  return getPathOnboardingSteps({
    goal: { details, kind: "exam", replacesGoalId: null, targetDate: null },
    profile: SET_UP_PROFILE,
  });
}

function languageSteps(details: Record<string, unknown>) {
  return getPathOnboardingSteps({
    goal: { details, kind: "language", replacesGoalId: null, targetDate: null },
    profile: SET_UP_PROFILE,
  });
}

describe(getPathOnboardingSteps, () => {
  it("asks a learn goal what it's for and how much they know", () => {
    const steps = getPathOnboardingSteps({
      goal: {
        details: { subject: "Quantum physics" },
        kind: "learn",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: NEW_PROFILE,
    });

    expect(steps).toStrictEqual(["purpose", "level", "buddy", "placement", "plan"]);
  });

  it("asks nothing of the next level of a finished plan: only its plan is ahead", () => {
    const steps = getPathOnboardingSteps({
      goal: {
        details: { courseLevel: "beginner", level: "basic" },
        kind: "learn",
        replacesGoalId: "goal-1",
        targetDate: null,
      },
      profile: NEW_PROFILE,
    });

    expect(steps).toStrictEqual(["plan"]);
  });

  it("skips what the typed goal already said", () => {
    const steps = getPathOnboardingSteps({
      goal: {
        details: { level: "basic", purpose: "work", role: "Marketing analyst" },
        kind: "learn",
        replacesGoalId: null,
        targetDate: "2027-01-31",
      },
      profile: SET_UP_PROFILE,
    });

    expect(steps).toStrictEqual(["placement", "plan"]);
  });

  it("asks for the role only when the goal is for work", () => {
    const steps = getPathOnboardingSteps({
      goal: { details: { purpose: "work" }, kind: "learn", replacesGoalId: null, targetDate: null },
      profile: SET_UP_PROFILE,
    });

    expect(steps.slice(0, 2)).toStrictEqual(["level", "role"]);
  });

  it("asks a career change for the role they want, even when the words gave their current one", () => {
    const asks = getPathOnboardingSteps({
      goal: {
        details: { purpose: "careerChange", role: "Teacher" },
        kind: "learn",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: SET_UP_PROFILE,
    });

    const knows = getPathOnboardingSteps({
      goal: {
        details: { purpose: "careerChange", targetPosition: "UX designer" },
        kind: "learn",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: SET_UP_PROFILE,
    });

    expect(asks.slice(0, 2)).toStrictEqual(["level", "role"]);
    expect(knows).not.toContain("role");
  });

  it("asks an exam for its target but never for a date, which comes from the notice", () => {
    const withoutTarget = getPathOnboardingSteps({
      goal: {
        details: { examName: "ENEM", examTarget: "admission" },
        kind: "exam",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: SET_UP_PROFILE,
    });

    const withTarget = getPathOnboardingSteps({
      goal: {
        details: { examName: "ENEM", examTarget: "admission", targetCourse: "Nursing" },
        kind: "exam",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: SET_UP_PROFILE,
    });

    expect(withoutTarget).toStrictEqual(["target", "level", "placement", "plan"]);
    expect(withTarget).toStrictEqual(["level", "placement", "plan"]);
  });

  it("keeps a typed exam's populated notice date without asking for it", () => {
    expect(
      getPathOnboardingSteps({
        goal: {
          details: { level: "none" },
          kind: "exam",
          replacesGoalId: null,
          targetDate: "2027-01-31",
        },
        profile: SET_UP_PROFILE,
      }),
    ).toStrictEqual(["plan"]);
  });

  it.each(["passed", "today"] as const)(
    "asks for a new date when the exam's is %s, even after the learner answered it",
    (dateProblem) => {
      expect(
        getPathOnboardingSteps({
          goal: {
            dateProblem,
            details: { answered: ["purpose", "targetDate", "level", "placement"] },
            kind: "exam",
            replacesGoalId: null,
            targetDate: "2020-10-01",
          },
          profile: SET_UP_PROFILE,
        }),
      ).toStrictEqual(["targetDate", "plan"]);
    },
  );

  it("asks an exam for its date when no sitting falls in the month it understood, until the learner answers", () => {
    const goal = {
      dateProblem: "noSitting" as const,
      details: { level: "none" },
      kind: "exam" as const,
      replacesGoalId: null,
      targetDate: "2027-02-15",
    };

    expect(getPathOnboardingSteps({ goal, profile: SET_UP_PROFILE })).toStrictEqual([
      "targetDate",
      "plan",
    ]);

    expect(
      getPathOnboardingSteps({
        goal: { ...goal, details: { answered: ["targetDate"], level: "none" } },
        profile: SET_UP_PROFILE,
      }),
    ).toStrictEqual(["plan"]);
  });

  it("asks only for the target the exam has: a position for a civil service exam, nothing for a pass", () => {
    expect(examSteps({ examTarget: "position", targetPosition: "Agente" })).not.toContain("target");
    expect(examSteps({ examTarget: "position", targetScore: "80 pontos" })[0]).toBe("target");
    expect(examSteps({ examName: "OAB" })).not.toContain("target");
  });

  it("asks a class test from the learner's own material for its date, which no notice gives", () => {
    const steps = getPathOnboardingSteps({
      goal: {
        details: { examName: "Biology test", materialIntent: "exam" },
        kind: "exam",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: SET_UP_PROFILE,
    });

    expect(steps).toContain("targetDate");
  });

  it("asks a typed class test for its date too, since no notice gives a school's own test", () => {
    expect(examSteps({ classTest: true, subject: "기말고사" })).toContain("targetDate");
  });

  it("asks a language goal why, unless it said so", () => {
    const steps = getPathOnboardingSteps({
      goal: {
        details: { level: "basic" },
        kind: "language",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: SET_UP_PROFILE,
    });

    expect(steps).toStrictEqual(["reason", "placement", "plan"]);
  });

  it("asks a language goal why until its words give the level it aims for", () => {
    expect(languageSteps({ level: "basic", reason: "talk with my partner's family" })).toContain(
      "reason",
    );

    expect(languageSteps({ level: "basic", reason: "fluent", targetScore: "fluent" })).toContain(
      "reason",
    );

    expect(languageSteps({ level: "basic", targetScore: "B1" })).not.toContain("reason");
  });

  it("asks the AI's follow-ups for unusual goals", () => {
    const steps = getPathOnboardingSteps({
      goal: {
        details: {
          followUps: [{ answer: null, question: "Which instrument does the band need?" }],
        },
        kind: "learn",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: SET_UP_PROFILE,
    });

    expect(steps.slice(0, 3)).toStrictEqual(["purpose", "level", "followUps"]);
  });

  it("skips placement for someone starting from nothing", () => {
    const steps = getPathOnboardingSteps({
      goal: {
        details: { level: "none", purpose: "overview" },
        kind: "learn",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: SET_UP_PROFILE,
    });

    expect(steps).toStrictEqual(["plan"]);
  });

  it("offers the buddy once, in the first onboarding, to learners without one", () => {
    const answered = { answered: ["purpose", "targetDate", "level", "placement"] };

    const goal = {
      details: answered,
      kind: "learn" as const,
      replacesGoalId: null,
      targetDate: null,
    };

    const firstGoal = { ...SET_UP_PROFILE, hasEarlierGoals: false };

    expect(getPathOnboardingSteps({ goal, profile: firstGoal })).toStrictEqual(["buddy", "plan"]);

    expect(
      getPathOnboardingSteps({ goal, profile: { ...firstGoal, hasBuddy: true } }),
    ).toStrictEqual(["plan"]);

    expect(getPathOnboardingSteps({ goal, profile: SET_UP_PROFILE })).toStrictEqual(["plan"]);
  });

  it("remembers a buddy answer, picked or skipped", () => {
    expect(
      getPathOnboardingSteps({
        goal: {
          details: { answered: ["buddy"] },
          kind: "learn",
          replacesGoalId: null,
          targetDate: null,
        },
        profile: NEW_PROFILE,
      }),
    ).not.toContain("buddy");
  });

  it("asks a course start for its level and places the learner", () => {
    const steps = getPathOnboardingSteps({
      goal: {
        details: { courseStart: { chapterId: null } },
        kind: "learn",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: NEW_PROFILE,
    });

    expect(steps).toStrictEqual(["level", "buddy", "placement", "plan"]);
  });

  it("gives a language course its level test, without asking why they learn it", () => {
    const steps = getPathOnboardingSteps({
      goal: {
        details: { courseStart: { chapterId: null } },
        kind: "language",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: SET_UP_PROFILE,
    });

    expect(steps).toStrictEqual(["level", "placement", "plan"]);
  });

  it.each(["exam"] as const)(
    "asks the learner starting a %s course to answer its populated default date",
    (kind) => {
      expect(
        getPathOnboardingSteps({
          goal: {
            details: { answered: ["level"], courseStart: { chapterId: null }, level: "none" },
            kind,
            replacesGoalId: null,
            targetDate: "2027-01-31",
          },
          profile: SET_UP_PROFILE,
          publicDate: "2027-01-31",
        }),
      ).toStrictEqual(["targetDate", "plan"]);
    },
  );

  it.each(["2027-01-31"])(
    "skips an exam course's date question once its date %s is answered",
    (targetDate) => {
      expect(
        getPathOnboardingSteps({
          goal: {
            details: {
              answered: ["targetDate", "level"],
              courseStart: { chapterId: null },
              level: "none",
            },
            kind: "exam",
            replacesGoalId: null,
            targetDate,
          },
          profile: SET_UP_PROFILE,
        }),
      ).toStrictEqual(["plan"]);
    },
  );

  it("goes to the plan when the learner picks a starting chapter", () => {
    const steps = getPathOnboardingSteps({
      goal: {
        details: { courseStart: { chapterId: "0190c9e2-8f1a-7000-8000-000000000001" } },
        kind: "learn",
        replacesGoalId: null,
        targetDate: null,
      },
      profile: SET_UP_PROFILE,
    });

    expect(steps).toStrictEqual(["plan"]);
  });

  it("keeps an exam course's unanswered exam choices in onboarding", () => {
    expect(
      getPathOnboardingSteps({
        goal: {
          details: { courseStart: { chapterId: null }, level: "none" },
          hasUnpickedChoice: true,
          kind: "exam",
          replacesGoalId: null,
          targetDate: "2027-01-31",
        },
        profile: SET_UP_PROFILE,
        publicDate: "2027-01-31",
      }),
    ).toStrictEqual(["targetDate", "examChoice", "plan"]);
  });

  it("has no screens for a quick explanation", () => {
    expect(
      getPathOnboardingSteps({
        goal: { details: {}, kind: "explain", replacesGoalId: null, targetDate: null },
        profile: NEW_PROFILE,
      }),
    ).toStrictEqual([]);
  });
});

describe(isGoalPathSetupLeft, () => {
  const courseStart = { chapterId: null };

  it("holds a default plan back while its questions are left, whether words or a course started it", () => {
    expect(
      isGoalPathSetupLeft({
        details: {
          answered: ["purpose", "targetDate", "level"],
          level: "basic",
          purpose: "overview",
        },
        kind: "learn",
        planRevealedAt: null,
        replacesGoalId: null,
        targetDate: null,
      }),
    ).toBe(true);

    expect(
      isGoalPathSetupLeft({
        details: { answered: ["level"], courseStart, level: "basic" },
        kind: "learn",
        planRevealedAt: null,
        replacesGoalId: null,
        targetDate: null,
      }),
    ).toBe(true);
  });

  it("lets the plan go once its questions are answered, buddy or not", () => {
    expect(
      isGoalPathSetupLeft({
        details: { answered: ["level", "targetDate", "placement"], courseStart },
        kind: "learn",
        planRevealedAt: null,
        replacesGoalId: null,
        targetDate: null,
      }),
    ).toBe(false);
  });

  it("lets a language goal set up before aims go, though its words gave a reason and no level", () => {
    const setUp = {
      details: {
        answered: ["targetDate", "level", "buddy", "placement"],
        level: "basic",
        reason: "Talk with my partner's family",
      },
      kind: "language" as const,
      replacesGoalId: null,
      targetDate: null,
    };

    expect(isGoalPathSetupLeft({ ...setUp, planRevealedAt: new Date("2026-10-01") })).toBe(false);
    expect(isGoalPathSetupLeft({ ...setUp, planRevealedAt: null })).toBe(true);
  });
});

function examQuestions({
  daysUnknown,
  details,
  hasUnpickedChoice,
  hasUnpickedRequiredChoice,
  targetDate = null,
}: {
  daysUnknown?: boolean;
  details: Record<string, unknown>;
  hasUnpickedChoice?: boolean;
  hasUnpickedRequiredChoice?: boolean;
  targetDate?: string | null;
}) {
  return getMissingQuestions({
    daysUnknown,
    details: { level: "basic", ...details },
    hasUnpickedChoice,
    hasUnpickedRequiredChoice,
    kind: "exam",
    targetDate,
  });
}

describe(getMissingQuestions, () => {
  it("asks an undated booked exam for its date once, and never an official one", () => {
    expect(examQuestions({ details: { examDay: "booked" } })).toStrictEqual(["targetDate"]);

    expect(
      examQuestions({ details: { answered: ["targetDate"], examDay: "booked" } }),
    ).toStrictEqual([]);

    expect(
      examQuestions({ details: { examDay: "booked" }, targetDate: "2027-03-01" }),
    ).toStrictEqual([]);

    expect(examQuestions({ details: { examDay: "official" } })).toStrictEqual([]);
  });

  it("asks an official exam for its date once its organizer was looked up and states none", () => {
    expect(examQuestions({ daysUnknown: true, details: { examDay: "official" } })).toStrictEqual([
      "targetDate",
    ]);
  });

  it("asks a country-dependent exam whose country nobody gave for it, once", () => {
    expect(examQuestions({ details: { countryDependent: true } })).toStrictEqual([
      "contentCountry",
    ]);

    expect(
      examQuestions({ details: { answered: ["contentCountry"], countryDependent: true } }),
    ).toStrictEqual([]);

    expect(examQuestions({ details: { countryDependent: false } })).toStrictEqual([]);
  });

  it("asks a choice that makes up the whole exam again after Decide later, and any other only once", () => {
    const deferred = { answered: ["examChoice"] };

    expect(
      examQuestions({
        details: deferred,
        hasUnpickedChoice: true,
        hasUnpickedRequiredChoice: true,
      }),
    ).toStrictEqual(["examChoice"]);

    expect(
      examQuestions({
        details: deferred,
        hasUnpickedChoice: true,
        hasUnpickedRequiredChoice: false,
      }),
    ).toStrictEqual([]);
  });
});

describe(getPathOnboardingSteps, () => {
  it.each([
    { asksDate: false, details: {}, kind: "learn", publicDate: null },
    { asksDate: false, details: {}, kind: "language", publicDate: null },
    { asksDate: true, details: { examDay: "booked" }, kind: "exam", publicDate: null },
    { asksDate: true, details: { materialIntent: "exam" }, kind: "exam", publicDate: null },
    { asksDate: true, details: {}, kind: "exam", publicDate: "2030-01-01" },
    {
      asksDate: false,
      details: { answered: ["targetDate"] },
      kind: "exam",
      publicDate: "2030-01-01",
    },
  ] as const)(
    "only asks for a missing exam date or confirmation of a public day",
    ({ asksDate, details, kind, publicDate }) => {
      const steps = getPathOnboardingSteps({
        goal: { details, kind, replacesGoalId: null, targetDate: publicDate },
        profile: SET_UP_PROFILE,
        publicDate,
      });

      expect(steps.includes("targetDate")).toBe(asksDate);
      expect(steps).not.toContain("schedule");
    },
  );
});
