import { once } from "@zoonk/utils/once";
import { type SelectedCoverage } from "../_utils/selected-summary-contract";
import { MINUTES_PER_DAY, MIN_DAILY_MINUTES } from "../daily-minutes";
import { type BuildPlanInput, type BuiltPlan, buildPlan } from "./build-plan";
import { getSkillValue } from "./coverage-measures";
import {
  type StudyScheduleAt,
  findFittingMinutes,
  planAtMinutes,
  withDailyMinutes,
} from "./daily-time-plans";
import { deepensMostAsked, readTopicMembership } from "./feasibility-topics";
import { findFittingDate } from "./fitting-date";
import { getFittingFloor } from "./fitting-floor";
import { type MostCoverage, findMostCoverage } from "./most-coverage";
import { fromIsoDate, toIsoDate } from "./plan-calendar";
import { getSelectedCoverage } from "./plan-coverage";
import { type ExamSubjectShare } from "./selected-coverage";

export type TimeCoverage = { coreFits: boolean; coveredShare: number };

export type PlanFeasibility = {
  alternative: { dailyMinutes: number; endDate: Date | null } | null;
  /** The same plan at another daily time, each time built once. */
  builtAt: (dailyMinutes: number) => BuiltPlan;
  /** The same plan with another end date, each date built once; null for an exam, whose date is the exam's. */
  builtBy: ((targetDate: Date) => BuiltPlan) | null;
  coreFits: boolean;
  coverageAt: (dailyMinutes: number) => TimeCoverage;
  coveredShare: number;
  deepensMostAsked: boolean;
  deadline: Date | null;
  endDate: Date | null;
  fits: boolean;
  fittingDate: Date | null;
  fullCourseEndDate: Date | null;
  measure: "exam" | "goal";
  most: MostCoverage | null;
  recommendedMinutes: number | null;
  skillFits: ReadonlyMap<string, number>;
  /**
   * Never read off `recommendedMinutes`: more time a day can cover less (a weekly mock takes a
   * study day).
   */
  timeCovers: boolean;
};

const ALTERNATIVE_MINUTES = 60;
const ALTERNATIVE_STEP = 30;

function studyingEverything(input: BuildPlanInput): BuildPlanInput {
  return input.goal.kind === "exam"
    ? { ...input, settings: { ...input.settings, fullCourse: true } }
    : { ...input, goal: { ...input.goal, targetDate: null } };
}

function toSkillFits(coverage: SelectedCoverage | null): Map<string, number> {
  return new Map(
    (coverage?.skills ?? []).map((skill) => [skill.skillId, getSkillValue(skill)] as const),
  );
}

function hasEveryTopic({ built, input }: { built: BuiltPlan; input: BuildPlanInput }): boolean {
  const isInPlan = readTopicMembership({
    items: built.items,
    known: input.knownSkillIds ?? new Set(),
    skills: input.graph.skills.filter((skill) => !skill.extra),
  });

  return built.skillMinutes.every(({ skillId }) => isInPlan(skillId));
}

export function fitsInDepth(input: BuildPlanInput): boolean {
  const built = buildPlan(withDailyMinutes(input, input.goal.dailyMinutes));
  return getSelectedCoverage({ built, examSubjects: null, input })?.fits ?? true;
}

function getFullCourseEnd(input: BuildPlanInput): Date | null {
  return buildPlan(studyingEverything(input)).estimate.endDate;
}

function getAlternative({ built, input }: { built: BuiltPlan; input: BuildPlanInput }) {
  const current = input.goal.dailyMinutes;

  const next = Math.min(
    MINUTES_PER_DAY,
    current < ALTERNATIVE_MINUTES ? ALTERNATIVE_MINUTES : current + ALTERNATIVE_STEP,
  );

  if (next <= current || built.estimate.endDate === null) {
    return null;
  }

  return { dailyMinutes: next, endDate: buildPlan(withDailyMinutes(input, next)).estimate.endDate };
}

export function getPlanFeasibility({
  examSubjects = null,
  input,
  planned = buildPlan(input),
  plannedInput,
  studyScheduleAt,
}: {
  examSubjects?: readonly ExamSubjectShare[] | null;
  input: BuildPlanInput;
  planned?: BuiltPlan;
  /** What `planned` was built from: a time tried with that same input reuses it. */
  plannedInput?: BuildPlanInput;
  studyScheduleAt?: StudyScheduleAt;
}): PlanFeasibility {
  const { mockMisses: _mockMisses, ...unprioritized } = input;
  const known = input.knownSkillIds ?? new Set<string>();
  const coverage = getSelectedCoverage({ built: planned, examSubjects, input });
  const deadline = coverage ? fromIsoDate(coverage.deadline) : null;

  const coreFits = coverage?.coreFits ?? hasEveryTopic({ built: planned, input });

  const fits = coverage?.fits ?? coreFits;
  const coveredShare = coverage ? (coverage.coveredShare ?? Number(coreFits)) : 1;
  const skillFits = toSkillFits(coverage);

  const fullCourseEndDate = once(() =>
    deadline && !fits ? getFullCourseEnd(unprioritized) : null,
  );

  const plannedAt = once(() =>
    planAtMinutes(
      unprioritized,
      studyScheduleAt,
      plannedInput && { built: planned, input: plannedInput },
    ),
  );

  const datedPlans = new Map<string, BuiltPlan>();

  const builtBy = (targetDate: Date): BuiltPlan => {
    const key = toIsoDate(targetDate);

    const plan =
      datedPlans.get(key) ??
      buildPlan(
        withDailyMinutes(
          { ...unprioritized, goal: { ...unprioritized.goal, targetDate } },
          input.goal.dailyMinutes,
          studyScheduleAt,
        ),
      );

    datedPlans.set(key, plan);
    return plan;
  };

  const selectedAt = (dailyMinutes: number) =>
    getSelectedCoverage({ built: plannedAt()(dailyMinutes), examSubjects, input });

  const coverageAt = (dailyMinutes: number): TimeCoverage => {
    const selected = selectedAt(dailyMinutes);

    const everyTopic =
      selected?.coreFits ?? hasEveryTopic({ built: plannedAt()(dailyMinutes), input });

    return { coreFits: everyTopic, coveredShare: selected?.coveredShare ?? Number(everyTopic) };
  };

  const timeCovers = once(
    () => deadline !== null && (fits || (selectedAt(input.goal.dailyMinutes)?.fits ?? false)),
  );

  const fittingFloor = once(() =>
    getFittingFloor({
      built: plannedAt()(MIN_DAILY_MINUTES),
      examSubjects,
      input,
      studyScheduleAt,
    }),
  );

  const recommendedMinutes = once(() =>
    deadline
      ? findFittingMinutes((minutes) => selectedAt(minutes)?.fits ?? false, fittingFloor())
      : null,
  );

  const most = once(() =>
    deadline && recommendedMinutes() === null ? findMostCoverage(coverageAt) : null,
  );

  const alternative = once(() => (deadline ? null : getAlternative({ built: planned, input })));

  const fittingDate = once(() =>
    input.goal.kind !== "exam" && deadline && !fits && recommendedMinutes() === null
      ? findFittingDate({
          end: fullCourseEndDate(),
          fitsBy: (targetDate) => fitsInDepth({ ...input, goal: { ...input.goal, targetDate } }),
        })
      : null,
  );

  // Lazy: each builds a plan per time it tries, and most readers never ask.
  return {
    get alternative() {
      return alternative();
    },
    builtAt: (dailyMinutes) => plannedAt()(dailyMinutes),
    builtBy: input.goal.kind === "exam" ? null : builtBy,
    coreFits,
    coverageAt,
    coveredShare,
    deadline,
    deepensMostAsked: deepensMostAsked({ input, known, skillFits }),
    endDate: planned.estimate.endDate,
    fits,
    get fittingDate() {
      return fittingDate();
    },
    get fullCourseEndDate() {
      return fullCourseEndDate();
    },
    measure: coverage?.measure ?? "goal",
    get most() {
      return most();
    },
    get recommendedMinutes() {
      return recommendedMinutes();
    },
    skillFits,
    get timeCovers() {
      return timeCovers();
    },
  };
}
