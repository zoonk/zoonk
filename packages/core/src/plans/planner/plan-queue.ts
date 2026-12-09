import { type GoalKind } from "@zoonk/db";
import { type TeachingInput, buildTeachingQueue } from "../path/teaching-queue";
import { getAreaRates } from "./area-rates";
import { type BossMinutes, getPlannedBossMinutes } from "./boss-minutes";
import { addPhaseCheckpoints } from "./phase-checkpoints";
import { type PlanBase } from "./plan-bases";
import { getLearningShare } from "./plan-phases";
import { PLAN_EPSILON } from "./plan-precision";
import { type PlanGraphSkill } from "./plan-state";
import {
  DEFAULT_LESSON_MINUTES,
  type PlannerLesson,
  type QueueUnit,
  assignLessonSkills,
} from "./plan-units";
import { orderSkills } from "./skill-order";
import { countStandInLessons } from "./stand-in-size";

type QueueInput = TeachingInput & {
  bases?: readonly PlanBase[];
  bossMinutes?: BossMinutes;
  goal: { kind: GoalKind; targetDate: Date | null };
  paceFactor: number;
};

function isExamSchedule(goal: QueueInput["goal"]): boolean {
  return goal.kind === "exam" && goal.targetDate !== null;
}

function getSkillMinutes({
  input,
  skill,
  taught,
}: {
  input: QueueInput;
  skill: PlanGraphSkill;
  taught: ReadonlyMap<string | undefined, readonly PlannerLesson[]>;
}) {
  const lessons = taught.get(skill.skillId) ?? [];

  const outlined = lessons.reduce((total, lesson) => total + lesson.minutes, 0);

  const standIn = countStandInLessons({
    domain: skill.domain,
    lessons: skill.lessons,
    outlined: skill.outlined,
    taught: lessons.length,
  });

  return (outlined + standIn * DEFAULT_LESSON_MINUTES) * input.paceFactor;
}

export function buildPlanQueue(input: QueueInput): {
  focused: Set<string>;
  mockPriority: ReadonlyMap<string, number>;
  prerequisites: Map<string, string[]>;
  ranks: Map<string, number>;
  rates: Map<string, number> | null;
  units: QueueUnit[];
  values: Map<string, number>;
} {
  const examPriority = isExamSchedule(input.goal);
  const isExam = input.goal.kind === "exam";

  const {
    ordered,
    prerequisites,
    units: teaching,
  } = buildTeachingQueue({
    examPriority,
    input,
    paceFactor: input.paceFactor,
    preserveCourseOrder: input.goal.targetDate === null,
  });

  const assigned = assignLessonSkills({ lessons: input.lessons, skills: ordered });
  const taught = Map.groupBy(input.lessons, (lesson) => assigned.get(lesson.lessonId));

  const sized = ordered.map((skill) => ({
    ...skill,
    minutes: getSkillMinutes({ input, skill, taught }),
  }));

  const essentialMinutes = new Map(
    (input.bases ?? []).map((base) => [base.skillId, base.minutes.essential]),
  );

  const coreOnly = new Set(
    sized
      .filter(
        (skill) =>
          skill.minutes <= (essentialMinutes.get(skill.skillId) ?? -Infinity) + PLAN_EPSILON,
      )
      .map((skill) => skill.skillId),
  );

  const units = teaching.map((unit) =>
    coreOnly.has(unit.skillId ?? "") ? { ...unit, coreOnly: true } : unit,
  );

  const followsCourse =
    input.goal.targetDate === null && input.lessons.some((lesson) => lesson.courseOrder);

  const rates =
    isExam && !followsCourse ? getAreaRates({ graph: input.graph, skills: sized }) : null;

  const ranks = new Map(ordered.map((skill) => [skill.skillId, skill.rank]));
  const values = new Map(ordered.map((skill) => [skill.skillId, skill.value]));
  const focused = new Set(ordered.filter((skill) => skill.focused).map((skill) => skill.skillId));

  const missed = orderSkills({
    compare: (a, b) =>
      a.phase - b.phase || b.mockPriority - a.mockPriority || (b.weight ?? 1) - (a.weight ?? 1),
    prerequisites,
    skills: ordered.filter((skill) => skill.mockPriority > 0),
  });

  const mockPriority = new Map(
    missed.map((skill, index) => [skill.skillId, missed.length - index]),
  );

  const priorities = { focused, mockPriority, prerequisites, ranks, rates, values };

  if (isExamSchedule(input.goal) || input.goal.kind === "explain") {
    return { ...priorities, units };
  }

  const share = getLearningShare({ phaseKind: "learn", practiceBias: input.settings.practiceBias });

  const withCheckpoints = addPhaseCheckpoints({
    getMinutes: (phase) =>
      getPlannedBossMinutes({ bossMinutes: input.bossMinutes, goalKind: input.goal.kind, phase }) *
      share,
    phaseNames: input.graph.phases.map((phase) => phase.name),
    units,
  });

  return { ...priorities, units: withCheckpoints };
}
