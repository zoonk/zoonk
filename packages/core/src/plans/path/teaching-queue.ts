import { type CourseLevel, type GoalKind } from "@zoonk/db";
import { findBeyondNoticeSkillIds } from "../path/beyond-notice-skills";
import { buildDeepeningLessonUnits } from "../path/deepen-units";
import { getHarderStartSkillIds, getSkillArea } from "../path/graph-areas";
import { type ExistingPlanItem } from "../path/plan-items";
import { type PlanGraph, type PlanGraphSkill, type PlanSettings } from "../path/plan-state";
import { type PlannerLesson, type QueueUnit } from "../path/plan-units";
import { getSettledSkillIds } from "../path/settled-skills";
import {
  type MockMiss,
  type SkillReadiness,
  getExamValue,
  getSteerFactor,
  inheritValues,
  keepTeachingOrder,
  orderSkills,
} from "../path/skill-order";
import { putStartLessonFirst } from "../path/start-lesson";
import { type SkillLessonOrders } from "../path/topic-lessons";

export type TeachingInput = {
  bands?: ReadonlyMap<string, CourseLevel>;
  goal: { kind: GoalKind };
  graph: PlanGraph;
  lessonOrders?: SkillLessonOrders;
  items: readonly Pick<
    ExistingPlanItem,
    "chapterId" | "completedAt" | "kind" | "lessonId" | "skillId" | "status"
  >[];
  lessons: readonly PlannerLesson[];
  missedSkillIds?: ReadonlySet<string>;
  mockMisses?: ReadonlyMap<string, MockMiss>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  readiness: ReadonlyMap<string, SkillReadiness>;
  /** The exam's subjects when its notice says what they count (`getScoredAreas`). */
  scoredAreas?: ReadonlySet<string>;
  settings: PlanSettings;
  /** A conversation goal's situations learners talk through; absent for any other focus. */
  spokenSkillIds?: ReadonlySet<string>;
  startLessonId?: string | null;
  strongAreas?: ReadonlySet<string>;
};

type RankedSkill = PlanGraphSkill & {
  area: string;
  beyondNotice: boolean;
  focused: boolean;
  index: number;
  reduced: boolean;
  value: number;
  baseValue: number;
  rank: number;
};

export function getSteer({
  area,
  settings,
  skillId,
}: {
  area: string;
  settings: PlanSettings;
  skillId: string;
}): { focused: boolean; reduced: boolean } {
  const part = settings.focusParts.find((focusPart) => focusPart.area === area);
  const focused = settings.focusAreas.includes(area) && (!part || part.skillIds.includes(skillId));

  return { focused, reduced: !focused && settings.reducedAreas.includes(area) };
}

/**
 * A skill is never studied in an earlier round than what it builds on, whatever round a graph
 * stored for it. An outcome keeps the graph's place too: a career's job search closes the path even
 * when its only listed prerequisite is the first project.
 */
function getStudyRounds(input: TeachingInput): Map<string, number> {
  const firstRounds = getFirstRounds(input);

  // Kept prerequisites come earlier in the graph, so each one's round is already settled.
  return input.graph.skills.reduce((rounds, skill) => {
    const required = (input.prerequisites.get(skill.skillId) ?? []).filter((id) => rounds.has(id));
    const reached = Math.max(0, ...required.map((id) => rounds.get(id) ?? 0));
    const own = skill.round - (firstRounds.get(getSkillArea(skill)) ?? 0);

    return rounds.set(skill.skillId, Math.max(own, reached));
  }, new Map<string, number>());
}

/**
 * Every subject an exam's notice scores, or the learner focuses, starts in the path's first round:
 * what it builds on is all that holds it back, so one the graph drew later, such as the job's own subject that decides most
 * of the score, doesn't wait for every other subject's basics. A test whose notice splits no score,
 * such as a class test, keeps the graph's rounds: its areas are often steps of one subject.
 */
function getFirstRounds({ graph, scoredAreas, settings }: TeachingInput): Map<string, number> {
  const early = new Set(scoredAreas && [...scoredAreas, ...settings.focusAreas]);
  const scored = graph.skills.filter((skill) => !skill.extra && early.has(getSkillArea(skill)));

  return new Map(
    [...Map.groupBy(scored, (skill) => getSkillArea(skill))].map(([area, skills]) => [
      area,
      Math.min(...skills.map((skill) => skill.round)),
    ]),
  );
}

function rankSkills({
  input,
  rounds,
}: {
  input: TeachingInput;
  rounds: ReadonlyMap<string, number>;
}): RankedSkill[] {
  const skipped = new Set(input.settings.skippedAreas);
  const settled = getSettledSkillIds(input);
  const pastStart = getHarderStartSkillIds(input);

  const beyond = findBeyondNoticeSkillIds({
    graph: input.graph,
    prerequisites: input.prerequisites,
    scoredAreas: input.scoredAreas,
  });

  const studied = input.graph.skills
    .map((skill, index) => ({ area: getSkillArea(skill), index, skill }))
    .filter(
      ({ area, skill }) =>
        !skipped.has(area) && !settled.has(skill.skillId) && !pastStart.has(skill.skillId),
    );

  const kept = studied.map(({ area, index, skill }) => {
    const { focused, reduced } = getSteer({
      area,
      settings: input.settings,
      skillId: skill.skillId,
    });

    const readiness = input.readiness.get(skill.skillId);
    const mockMiss = input.mockMisses?.get(skill.skillId);
    const baseValue = getExamValue({ mockMiss, readiness, weight: skill.weight ?? 1 });

    const value = getExamValue({
      mockMiss,
      readiness,
      weight: (skill.weight ?? 1) * getSteerFactor({ focused, reduced }),
    });

    const round = rounds.get(skill.skillId) ?? skill.round;

    const beyondNotice = beyond.has(skill.skillId);

    return { ...skill, area, baseValue, beyondNotice, focused, index, reduced, round, value };
  });

  const ranks = inheritValues({
    prerequisites: input.prerequisites,
    values: new Map(kept.map((skill) => [skill.skillId, skill.value])),
  });

  return kept.map((skill) => ({ ...skill, rank: ranks.get(skill.skillId) ?? skill.value }));
}

function compareByRound(a: RankedSkill, b: RankedSkill): number {
  return (
    a.round - b.round ||
    Number(b.focused) - Number(a.focused) ||
    Number(a.reduced) - Number(b.reduced) ||
    a.index - b.index
  );
}

function compareExamSkills(a: RankedSkill, b: RankedSkill): number {
  return (
    a.round - b.round ||
    Number(b.focused) - Number(a.focused) ||
    Number(a.reduced) - Number(b.reduced) ||
    Number(a.beyondNotice) - Number(b.beyondNotice) ||
    b.rank - a.rank ||
    a.index - b.index
  );
}

/** A conversation goal opens with a situation learners talk through, at the band it starts in. */
function findTalkFirstLesson({
  input,
  units,
}: {
  input: TeachingInput;
  units: readonly QueueUnit[];
}): string | null {
  const { bands, spokenSkillIds } = input;
  const [first] = units;

  if (
    !spokenSkillIds ||
    !first?.skillId ||
    spokenSkillIds.has(first.skillId) ||
    input.items.some((item) => item.kind === "lesson" && item.status === "done")
  ) {
    return null;
  }

  const band = bands?.get(first.skillId);

  const spoken = units.find(
    (unit) =>
      unit.lessonId !== null &&
      unit.round === first.round &&
      unit.skillId !== null &&
      spokenSkillIds.has(unit.skillId) &&
      bands?.get(unit.skillId) === band,
  );

  return spoken?.lessonId ?? null;
}

export function buildTeachingQueue({
  input: given,
  preserveCourseOrder,
}: {
  input: TeachingInput;
  preserveCourseOrder: boolean;
}) {
  const input = {
    ...given,
    prerequisites: keepTeachingOrder({
      prerequisites: given.prerequisites,
      skillIds: given.graph.skills.map((skill) => skill.skillId),
    }),
  };

  const rounds = getStudyRounds(input);

  const ordered = orderSkills({
    compare: input.goal.kind === "exam" ? compareExamSkills : compareByRound,
    prerequisites: input.prerequisites,
    skills: rankSkills({ input, rounds }),
  });

  const lessonUnits = buildDeepeningLessonUnits({ ...input, preserveCourseOrder, skills: ordered });

  const units = putStartLessonFirst({
    lessonId: input.startLessonId ? null : findTalkFirstLesson({ input, units: lessonUnits }),
    prerequisites: input.prerequisites,
    units: lessonUnits,
  });

  return { ordered, prerequisites: input.prerequisites, rounds, units };
}
