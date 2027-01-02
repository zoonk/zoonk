import { type CourseLevel, type GoalKind } from "@zoonk/db";
import { findBeyondNoticeSkillIds } from "../path/beyond-notice-skills";
import { buildDeepeningLessonUnits } from "../path/deepen-units";
import { type ExamTopicFacts } from "../path/exam-order";
import { getHarderStartSkillIds, getSkillArea } from "../path/graph-areas";
import { type ExistingPlanItem } from "../path/plan-items";
import { type PlanGraph, type PlanGraphSkill, type PlanSettings } from "../path/plan-state";
import { type PlannerLesson, type QueueUnit } from "../path/plan-units";
import { getSettledSkillIds } from "../path/settled-skills";
import { type TopicMiss, getExamValue, keepTeachingOrder, orderSkills } from "../path/skill-order";
import { putStartLessonFirst } from "../path/start-lesson";
import { type SkillLessonOrders } from "../path/topic-lessons";

export type TeachingInput = {
  bands?: ReadonlyMap<string, CourseLevel>;
  /** Absent for any other goal. */
  exam?: ExamTopicFacts;
  goal: { kind: GoalKind };
  graph: PlanGraph;
  lessonOrders?: SkillLessonOrders;
  items: readonly Pick<
    ExistingPlanItem,
    "chapterId" | "completedAt" | "kind" | "lessonId" | "skillId" | "status"
  >[];
  lessons: readonly PlannerLesson[];
  missedSkillIds?: ReadonlySet<string>;
  mockMisses?: ReadonlyMap<string, TopicMiss>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  /** The exam's subjects when its notice says what they count (`getScoredAreas`). */
  scoredAreas?: ReadonlySet<string>;
  settings: PlanSettings;
  /** A conversation goal's situations learners talk through; absent for any other focus. */
  spokenSkillIds?: ReadonlySet<string>;
  startLessonId?: string | null;
  strongAreas?: ReadonlySet<string>;
};

export type RankedSkill = PlanGraphSkill & {
  area: string;
  focused: boolean;
  index: number;
  missed: boolean;
  reduced: boolean;
  /** What an exam's topic can still win the learner; 0 for one the exam never asks. */
  value: number;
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
  const parts = settings.focusParts.filter((part) => part.area === area);

  const focused =
    settings.focusAreas.includes(area) &&
    (parts.length === 0 || parts.some((part) => part.skillIds.includes(skillId)));

  return { focused, reduced: !focused && settings.reducedAreas.includes(area) };
}

/**
 * A skill is never studied in an earlier round than what it builds on, whatever round a graph
 * stored for it. An outcome keeps the graph's place too: a career's job search closes the path even
 * when its only listed prerequisite is the first project.
 */
function getStudyRounds(input: TeachingInput): Map<string, number> {
  // Kept prerequisites come earlier in the graph, so each one's round is already settled.
  return input.graph.skills.reduce((rounds, skill) => {
    const required = (input.prerequisites.get(skill.skillId) ?? []).filter((id) => rounds.has(id));
    const reached = Math.max(0, ...required.map((id) => rounds.get(id) ?? 0));

    return rounds.set(skill.skillId, Math.max(skill.round, reached));
  }, new Map<string, number>());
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

  const isAsked = (skillId: string, focused: boolean) => focused || !beyond.has(skillId);

  return input.graph.skills.flatMap((skill, index): RankedSkill[] => {
    const area = getSkillArea(skill);
    const { skillId } = skill;

    if (skipped.has(area) || settled.has(skillId) || pastStart.has(skillId)) {
      return [];
    }

    const steer = getSteer({ area, settings: input.settings, skillId });

    const miss =
      input.mockMisses?.get(skillId) ?? (input.exam?.stuck.has(skillId) ? "missed" : undefined);

    const value = getExamValue({
      known: input.exam?.known.get(skillId) ?? 0,
      miss,
      steer,
      worth: input.exam?.worth.get(skillId) ?? skill.weight ?? 1,
    });

    return [
      {
        ...skill,
        ...steer,
        area,
        index,
        missed: miss !== undefined,
        round: rounds.get(skillId) ?? skill.round,
        value: isAsked(skillId, steer.focused) ? value : 0,
      },
    ];
  });
}

function compareByRound(a: RankedSkill, b: RankedSkill): number {
  return (
    a.round - b.round ||
    Number(b.focused) - Number(a.focused) ||
    Number(a.reduced) - Number(b.reduced) ||
    a.index - b.index
  );
}

/** Which topic leads when two are worth the same, and which one teaches a lesson two share. */
function compareExamSkills(a: RankedSkill, b: RankedSkill): number {
  return b.value - a.value || a.round - b.round || a.index - b.index;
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
