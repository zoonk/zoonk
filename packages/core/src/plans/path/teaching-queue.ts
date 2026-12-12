import { type CourseLevel, type GoalKind } from "@zoonk/db";
import { markAnnouncedUnits } from "../path/announced-lessons";
import { findBeyondNoticeSkillIds } from "../path/beyond-notice-skills";
import { markChapterInProgress, putChapterInProgressFirst } from "../path/chapter-in-progress";
import { buildDeepeningLessonUnits } from "../path/deepen-units";
import { getHarderStartSkillIds, getSkillArea, keepWrittenTestsIn } from "../path/graph-areas";
import { type ExistingPlanItem } from "../path/plan-items";
import { type PlanGraph, type PlanGraphSkill, type PlanSettings } from "../path/plan-state";
import { type PlannerLesson, type QueueUnit } from "../path/plan-units";
import { getSettledSkillIds } from "../path/settled-skills";
import {
  FOCUS_WEIGHT_FACTOR,
  type MockMiss,
  type SkillReadiness,
  getExamValue,
  inheritValues,
  keepTeachingOrder,
  orderSkills,
} from "../path/skill-order";
import { putStartLessonFirst } from "../path/start-lesson";

export type TeachingInput = {
  announcements?: readonly string[];
  bands?: ReadonlyMap<string, CourseLevel>;
  deepeningKeep?: ReadonlySet<string>;
  goal: { kind: GoalKind };
  graph: PlanGraph;
  items: readonly Pick<
    ExistingPlanItem,
    "chapterId" | "completedAt" | "kind" | "lessonId" | "skillId" | "status"
  >[];
  lessons: readonly PlannerLesson[];
  missedSkillIds?: ReadonlySet<string>;
  mockMisses?: ReadonlyMap<string, MockMiss>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  readiness: ReadonlyMap<string, SkillReadiness>;
  /** The keys of every lesson the goal's sets have held, finished or not. */
  setLessonKeys?: ReadonlySet<string>;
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
  mockPriority: number;
  value: number;
  baseValue: number;
  rank: number;
};

function isFocused({
  area,
  settings,
  skillId,
}: {
  area: string;
  settings: PlanSettings;
  skillId: string;
}): boolean {
  const part = settings.focusParts.find((focusPart) => focusPart.area === area);
  return settings.focusAreas.includes(area) && (!part || part.skillIds.includes(skillId));
}

function getSteerFactor({ focused, reduced }: { focused: boolean; reduced: boolean }): number {
  if (focused) {
    return FOCUS_WEIGHT_FACTOR;
  }

  return reduced ? 1 / FOCUS_WEIGHT_FACTOR : 1;
}

function getPhaseEnds(graph: PlanGraph): Set<string> {
  const lastOf = graph.skills.reduce(
    (last, skill) => last.set(skill.phase, skill.skillId),
    new Map<number, string>(),
  );

  return new Set(lastOf.values());
}

/**
 * A skill is never studied in an earlier phase than what it builds on, whatever phase a graph
 * stored for it; an outcome comes forward to the phase its prerequisites reach.
 */
function getStudyPhases(input: TeachingInput): Map<string, number> {
  const isExam = input.goal.kind === "exam";
  const phaseEnds = getPhaseEnds(input.graph);

  // Kept prerequisites come earlier in the graph, so each one's phase is already settled.
  return input.graph.skills.reduce((phases, skill) => {
    const required = (input.prerequisites.get(skill.skillId) ?? []).filter((id) => phases.has(id));
    const stays = !skill.outcome || required.length === 0 || phaseEnds.has(skill.skillId);
    const reached = Math.max(0, ...required.map((id) => phases.get(id) ?? 0));

    if (isExam || stays) {
      return phases.set(skill.skillId, Math.max(skill.phase, reached));
    }

    return phases.set(skill.skillId, reached);
  }, new Map<string, number>());
}

function rankSkills({
  input,
  examPriority,
}: {
  input: TeachingInput;
  examPriority: boolean;
}): RankedSkill[] {
  const skipped = new Set(input.settings.skippedAreas);
  const settled = getSettledSkillIds(input);
  const pastStart = getHarderStartSkillIds(input);
  const phases = getStudyPhases(input);

  const beyond = findBeyondNoticeSkillIds({
    graph: input.graph,
    prerequisites: input.prerequisites,
  });

  const studied = input.graph.skills
    .map((skill, index) => ({ area: getSkillArea({ graph: input.graph, skill }), index, skill }))
    .filter(
      ({ area, skill }) =>
        !skipped.has(area) && !settled.has(skill.skillId) && !pastStart.has(skill.skillId),
    );

  const kept = studied.map(({ area, index, skill }) => {
    const focused = isFocused({ area, settings: input.settings, skillId: skill.skillId });
    const reduced = !focused && input.settings.reducedAreas.includes(area);

    const readiness = input.readiness.get(skill.skillId);
    const mockMiss = input.mockMisses?.get(skill.skillId);
    const baseValue = getExamValue({ readiness, weight: skill.weight ?? 1 });

    const value = getExamValue({
      readiness,
      weight: (skill.weight ?? 1) * getSteerFactor({ focused, reduced }),
    });

    const outcome = skill.outcome === true && !examPriority;

    const phase = phases.get(skill.skillId) ?? skill.phase;

    const beyondNotice = beyond.has(skill.skillId);

    return {
      ...skill,
      area,
      baseValue,
      beyondNotice,
      focused,
      index,
      mockPriority: mockMiss === "shortPart" ? 2 : Number(mockMiss === "missed"),
      outcome,
      phase,
      reduced,
      value,
    };
  });

  const ranks = inheritValues({
    prerequisites: input.prerequisites,
    values: new Map(kept.map((skill) => [skill.skillId, skill.value])),
  });

  return kept.map((skill) => ({ ...skill, rank: ranks.get(skill.skillId) ?? skill.value }));
}

function compareByPhase(a: RankedSkill, b: RankedSkill): number {
  return (
    a.phase - b.phase ||
    Number(b.outcome) - Number(a.outcome) ||
    Number(b.focused) - Number(a.focused) ||
    Number(a.reduced) - Number(b.reduced) ||
    a.index - b.index
  );
}

function compareExamSkills(a: RankedSkill, b: RankedSkill): number {
  return (
    a.phase - b.phase ||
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
      unit.phase === first.phase &&
      unit.skillId !== null &&
      spokenSkillIds.has(unit.skillId) &&
      bands?.get(unit.skillId) === band,
  );

  return spoken?.lessonId ?? null;
}

export function buildTeachingQueue({
  examPriority,
  input: given,
  preserveCourseOrder,
}: {
  examPriority: boolean;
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

  const isExam = input.goal.kind === "exam";

  const ordered = orderSkills({
    compare: isExam ? compareExamSkills : compareByPhase,
    prerequisites: input.prerequisites,
    skills: rankSkills({ examPriority, input }),
  });

  const announced = markAnnouncedUnits({
    announcements: input.announcements ?? [],
    lessons: input.lessons,
    skills: input.graph.skills,
    units: buildDeepeningLessonUnits({ ...input, preserveCourseOrder, skills: ordered }),
  });

  // A language plan's topics take turns, so a started chapter waits for its topic's next turn.
  const inProgressFirst =
    input.goal.kind === "language"
      ? markChapterInProgress({
          items: input.items,
          setLessonKeys: input.setLessonKeys,
          units: announced,
        })
      : putChapterInProgressFirst({
          items: input.items,
          lessons: input.lessons,
          prerequisites: input.prerequisites,
          setLessonKeys: input.setLessonKeys,
          units: announced,
        });

  const lessonUnits = putStartLessonFirst({
    lessonId: input.startLessonId ?? findTalkFirstLesson({ input, units: inProgressFirst }),
    prerequisites: input.prerequisites,
    units: inProgressFirst,
  });

  const units = isExam
    ? keepWrittenTestsIn({ graph: input.graph, units: lessonUnits })
    : lessonUnits;

  return { ordered, prerequisites: input.prerequisites, units };
}
