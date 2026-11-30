import { describe, expect, it } from "vitest";
import { fromIsoDate } from "../planner/plan-calendar";
import { parsePlanSettings } from "../planner/plan-state";
import {
  type PlanSummary,
  readFreshPlanSummary,
  readPlanSummary,
  reduceCompletedSummary,
  reduceRestoredSummary,
} from "./plan-summary";
import { readSavedCourseForecast } from "./saved-course-forecast";
import { readSavedFeasibility } from "./saved-plan-advice";
import { type SelectedCoverage } from "./selected-summary-contract";

const plan = { id: "plan-a", userId: "learner-a", version: 7 };

const coverage: SelectedCoverage = {
  basis: "selected",
  coreFits: true,
  coveredShare: 0.5,
  deadline: "2026-11-01",
  fits: false,
  measure: "goal",
  shortLessons: [
    { countedRaw: 0, lessonId: "after", requiredRaw: 10, skillIds: ["s2"] },
    { countedRaw: 4, lessonId: "shared", requiredRaw: 10, skillIds: ["s1", "s2"] },
  ],
  skills: [
    { coveredRaw: 14, requiredRaw: 20, skillId: "s1", state: "measured", worth: 1 },
    { coveredRaw: 4, requiredRaw: 20, skillId: "s2", state: "measured", worth: 1 },
  ],
  targetDate: "2026-11-01",
};

const summary: PlanSummary = {
  advice: {
    feasibility: {
      coreFits: true,
      coveredShare: 1,
      deadline: null,
      deepensMostAsked: false,
      fits: true,
      measure: "goal",
      timeCovers: true,
    },
    fitOffer: null,
    fullCourseEndDate: null,
    suggested: null,
  },
  basis: {
    layoutInputVersion: 4,
    layoutSourceVersion: 0,
    layoutStudyDay: "2026-10-14",
    planId: plan.id,
    planVersion: plan.version,
    timeZone: "America/Sao_Paulo",
    userId: plan.userId,
  },
  schemaVersion: 4,
  selected: {
    bases: null,
    coverage,
    endDate: "2026-11-03",
    forecast: {
      basis: "estimated",
      dailyNeed: { basis: "estimated", minutes: 25 },
      finish: { date: "2026-11-03" },
    },
    phaseDates: { structureKey: null, trigger: false },
    requirement: { doneRaw: 0, remainingRaw: 40, totalRaw: 40 },
    sourceSkillIds: ["s1", "s2"],
    totalMinutes: 60,
  },
};

describe(readSavedCourseForecast, () => {
  it("moves an undated milestone and finish by the teaching minutes missed in a week", () => {
    const context = {
      goal: { dailyMinutes: 45, kind: "learn" as const, targetDate: null },
      items: [
        {
          chapterId: "chapter",
          completedAt: null,
          id: "lesson-item",
          kind: "lesson" as const,
          lessonId: "lesson",
          minutes: 45,
          phase: 0,
          position: 0,
          scheduledFor: fromIsoDate("2026-10-20"),
          skillId: "skill",
          status: "todo" as const,
          titleSnapshot: "Vectors",
        },
      ],
      phases: [
        {
          endDate: "2026-10-30",
          kind: "learn" as const,
          milestone: null,
          minutes: 100,
          name: "Basics",
          startDate: "2026-10-14",
        },
      ],
      state: {
        settings: parsePlanSettings({
          startDate: "2026-10-14",
          weekdayMinutes: [0, 45, 45, 45, 45, 45, 0],
        }),
      },
      timeZone: "UTC",
      today: fromIsoDate("2026-10-21"),
    };

    const onPace = readSavedCourseForecast({
      context: { ...context, items: context.items.map((item) => ({ ...item, status: "done" })) },
      summary,
    });

    const away = readSavedCourseForecast({ context, summary });

    expect(onPace.finish?.date).toBe("2026-11-03");
    expect(onPace.phases[0]?.endDate).toBe("2026-10-30");
    expect(away.finish?.date).toBe("2026-11-05");
    expect(away.phases[0]).toMatchObject({ endDate: "2026-11-03", startDate: "2026-10-14" });
    expect(context.phases[0]?.endDate).toBe("2026-10-30");
  });
});

describe(readPlanSummary, () => {
  it("describes the plan version it was posted with, whatever happened since", () => {
    expect(readPlanSummary({ plan, value: summary })).toStrictEqual(summary);
  });

  it.each([{ id: "plan-b" }, { userId: "learner-b" }, { version: 8 }])(
    "describes no other plan, owner or version (%j)",
    (change) => {
      expect(readPlanSummary({ plan: { ...plan, ...change }, value: summary })).toBeNull();
    },
  );

  it.each([
    null,
    {},
    { ...summary, schemaVersion: 1 },
    {
      basis: {
        inputVersion: 4,
        planId: plan.id,
        planVersion: plan.version,
        studyDay: "2026-10-14",
        timeZone: "UTC",
        userId: plan.userId,
      },
      schemaVersion: 1,
      selected: summary.selected,
    },
  ])("reads a legacy or unknown value as pending, never as a plan with no work (%#)", (value) => {
    expect(readPlanSummary({ plan, value })).toBeNull();
  });
});

describe(readFreshPlanSummary, () => {
  it("checks the session's saved plan and study day against a layout summary", () => {
    const basis = {
      layoutInputVersion: 4,
      layoutSourceVersion: 0,
      layoutStudyDay: "2026-10-14",
      planId: plan.id,
      planVersion: plan.version,
      timeZone: "America/Sao_Paulo",
      userId: plan.userId,
    };

    expect(readFreshPlanSummary({ basis, value: summary })?.selected).toStrictEqual(
      summary.selected,
    );

    expect(
      readFreshPlanSummary({ basis: { ...basis, layoutInputVersion: 5 }, value: summary }),
    ).toStrictEqual(summary);

    expect(
      readFreshPlanSummary({ basis: { ...basis, layoutStudyDay: "2026-10-15" }, value: summary }),
    ).toBeNull();
  });
});

describe(reduceCompletedSummary, () => {
  it("counts a lesson that ran past the deadline whole once it's done", () => {
    const reduction = reduceCompletedSummary({ completed: [{ lessonId: "shared" }], summary });

    expect(reduction).toMatchObject({ coveredShare: 0.75, kind: "reduced" });

    const reduced = reduction.kind === "reduced" ? reduction.summary : null;

    expect(reduced?.selected.coverage?.skills.map((skill) => skill.coveredRaw)).toStrictEqual([
      20, 10,
    ]);

    expect(reduced?.selected.coverage?.shortLessons.map((lesson) => lesson.lessonId)).toStrictEqual(
      ["after"],
    );

    expect(reduced?.basis).toStrictEqual(summary.basis);
    expect(reduced?.selected.requirement).toStrictEqual(summary.selected.requirement);
  });

  it("counts a shared lesson once however often it's reported", () => {
    const once = reduceCompletedSummary({ completed: [{ lessonId: "shared" }], summary });

    const twice = reduceCompletedSummary({
      completed: [{ lessonId: "shared" }, { lessonId: "shared" }],
      summary,
    });

    expect(twice).toStrictEqual(once);

    const again =
      once.kind === "reduced"
        ? reduceCompletedSummary({ completed: [{ lessonId: "shared" }], summary: once.summary })
        : null;

    expect(again).toStrictEqual({ kind: "unchanged" });
  });

  it("clears a time suggestion and its pending flag once the last short lesson is done", () => {
    const reduction = reduceCompletedSummary({
      completed: [{ lessonId: "shared" }, { lessonId: "after" }],
      summary: {
        ...summary,
        advice: {
          ...summary.advice,
          feasibility: { ...summary.advice.feasibility, fits: false, timeCovers: false },
          suggested: { kind: "everything", minutes: 30 },
          suggestionPending: true,
        },
      },
    });

    const reduced = reduction.kind === "reduced" ? reduction.summary : null;

    expect(readSavedFeasibility(reduced)).toMatchObject({ fits: true, timeCovers: true });
    expect(reduced?.advice).toMatchObject({ suggested: null, suggestionPending: false });
  });

  it("keeps missing topics out of its saved feasibility after crediting completed lessons", () => {
    const missingTopic = {
      ...summary,
      selected: { ...summary.selected, coverage: { ...coverage, coreFits: false } },
    };

    const reduction = reduceCompletedSummary({
      completed: [{ lessonId: "shared" }, { lessonId: "after" }],
      summary: missingTopic,
    });

    const reduced = reduction.kind === "reduced" ? reduction.summary : null;

    expect(reduced?.selected.coverage).toMatchObject({ coreFits: false, fits: false });

    expect(readSavedFeasibility(reduced)).toMatchObject({ coveredShare: 0.99 });
  });

  it("leaves the summary as it is for work it already counted whole", () => {
    expect(
      reduceCompletedSummary({ completed: [{ lessonId: "on-time" }, { lessonId: null }], summary }),
    ).toStrictEqual({ kind: "unchanged" });
  });

  it("reads a plan without a summary that describes it as pending", () => {
    expect(
      reduceCompletedSummary({ completed: [{ lessonId: "shared" }], summary: null }),
    ).toStrictEqual({ kind: "pending" });
  });
});

describe(reduceRestoredSummary, () => {
  it("restores the snapshot's summary for the restored version, with later progress counted", () => {
    const restored = reduceRestoredSummary({
      completed: [{ lessonId: "after" }, { lessonId: "on-time" }],
      planVersion: 9,
      summary,
    });

    expect(restored?.basis).toStrictEqual({ ...summary.basis, planVersion: 9 });
    expect(restored?.selected.coverage?.skills[1]?.coveredRaw).toBe(14);

    expect(readPlanSummary({ plan: { ...plan, version: 9 }, value: restored })).toStrictEqual(
      restored,
    );
  });

  it("restores a snapshot without one as pending", () => {
    expect(reduceRestoredSummary({ completed: [], planVersion: 9, summary: null })).toBeNull();
  });
});
