import { MAX_SITUATION_LESSONS } from "@zoonk/ai/tasks/curriculum/_utils/skill-lessons";
import { type CourseLevel, type GoalKind } from "@zoonk/db";
import { CEFR_LEVELS, type CefrLevel, parseCefrScore } from "@zoonk/utils/cefr";
import { type LanguageStart, getCefrHours } from "../../language/aims/language-aims";
import { AIM_BANDS, countPassedChapters } from "../../language/aims/language-bands";
import { getBandRank } from "../../learner/placement/placement-graph";
import {
  type PlanGraph,
  type PlanGraphSkill,
  type PlanSettings,
  type PlanState,
} from "./plan-state";

const BAND_ORDER = [...new Set(Object.values(AIM_BANDS))];

/** The band whose hours reach `hours`, so an aim of A2+ reaches into the intermediate band. */
function getBandAt(hours: number): CourseLevel {
  const reaches = (band: CourseLevel) =>
    CEFR_LEVELS.some((level, score) => AIM_BANDS[level] === band && getCefrHours(score) >= hours);

  return BAND_ORDER.find((band) => reaches(band)) ?? "advanced";
}

/** By situation, its place in the course, or null when it comes before a learner past A1 starts. */
type CourseStart = ReadonlyMap<string, number | null>;

/**
 * The beginner situations a learner past A1 passes over. The course decides, so their plan and their
 * first lesson start in one place, and a situation it has no chapter for yet goes by its own level.
 * A course nobody has outlined leaves it to the order of the graph its chapters will be written from.
 */
function listPassedInBand({
  cefrLevels,
  courseStart,
  skillIds,
}: {
  cefrLevels: ReadonlyMap<string, CefrLevel>;
  courseStart: CourseStart;
  skillIds: readonly string[];
}): Set<string> {
  if (courseStart.size > 0) {
    const isPassed = (id: string) =>
      courseStart.has(id) ? courseStart.get(id) === null : cefrLevels.get(id) === "A1";

    return new Set(skillIds.filter((id) => isPassed(id)));
  }

  const levels = skillIds.map((id) => {
    const level = cefrLevels.get(id);
    return level ? [level] : [];
  });

  return new Set(skillIds.slice(0, countPassedChapters(levels)));
}

/**
 * Situations the plan sets aside: those in bands above the aim's, so a trip course never reaches
 * C1 conversations, and those before the learner's start when there's something past them to plan. A
 * situation without a band counts in the aim's.
 */
function listLeftOut({
  aim,
  bandOf,
  cefrLevels,
  courseStart,
  coveredKept,
  graph,
  settledSkillIds,
  start,
  stopsAtAim,
}: {
  aim: number;
  bandOf: (skill: PlanGraphSkill) => CourseLevel;
  cefrLevels: ReadonlyMap<string, CefrLevel>;
  courseStart: CourseStart;
  /** Situations kept before the start, such as ones the learner began. */
  coveredKept: ReadonlySet<string>;
  graph: PlanGraph;
  settledSkillIds: ReadonlySet<string>;
  start: LanguageStart;
  stopsAtAim: boolean;
}): { aboveAim: Set<string>; covered: Set<string> } {
  const ceiling = getBandRank(getBandAt(aim));

  const isAboveAim = (skill: PlanGraphSkill) =>
    stopsAtAim && getBandRank(bandOf(skill)) > ceiling && !settledSkillIds.has(skill.skillId);

  const startBand = AIM_BANDS[start];

  const passed =
    start === "A2"
      ? listPassedInBand({
          cefrLevels,
          courseStart,
          skillIds: graph.skills.flatMap((skill) =>
            bandOf(skill) === startBand ? [skill.skillId] : [],
          ),
        })
      : new Set<string>();

  const isBeforeStart = (skill: PlanGraphSkill) => {
    const band = bandOf(skill);

    if (band === startBand) {
      return passed.has(skill.skillId);
    }

    return band !== "overview" && getBandRank(band) < getBandRank(startBand);
  };

  const hasLater = graph.skills.some(
    (skill) =>
      bandOf(skill) !== "overview" &&
      getBandRank(bandOf(skill)) <= ceiling &&
      !isBeforeStart(skill),
  );

  const isCovered = (skill: PlanGraphSkill) =>
    hasLater && isBeforeStart(skill) && !coveredKept.has(skill.skillId);

  const idsWhere = (test: (skill: PlanGraphSkill) => boolean) =>
    new Set(graph.skills.filter((skill) => test(skill)).map((skill) => skill.skillId));

  return { aboveAim: idsWhere(isAboveAim), covered: idsWhere(isCovered) };
}

/**
 * A situation teaches what its skill graph says it takes, up to a size a learner gets through
 * before the next one: a graph written before that size could give one 25 lessons. A level's guided
 * hours never stretch it, since they count practice, reviews and calls too. A topic a course
 * outlines is its chapter, which stays whole.
 */
function capSituations({
  graph,
  settledSkillIds,
}: {
  graph: PlanGraph;
  settledSkillIds: ReadonlySet<string>;
}): PlanGraph {
  return {
    ...graph,
    skills: graph.skills.map((skill) => {
      if (skill.outlined || settledSkillIds.has(skill.skillId)) {
        return skill;
      }

      const { graphLessons, ...rest } = skill;
      return { ...rest, lessons: Math.min(graphLessons ?? skill.lessons, MAX_SITUATION_LESSONS) };
    }),
  };
}

/**
 * The situations the course has chapters for, in its order: a learner who starts inside a band would
 * otherwise get an easy errand from its end second, where their own graph lists it. Any other keeps
 * its place among them.
 */
function followCourse({
  courseStart,
  graph,
}: {
  courseStart: CourseStart;
  graph: PlanGraph;
}): PlanGraph {
  const placeOf = (skill: PlanGraphSkill) => courseStart.get(skill.skillId) ?? null;

  const inOrder = graph.skills
    .filter((skill) => placeOf(skill) !== null)
    .toSorted((one, other) => (placeOf(one) ?? 0) - (placeOf(other) ?? 0))
    .values();

  return {
    ...graph,
    skills: graph.skills.map((skill) => {
      const next = placeOf(skill) === null ? null : inOrder.next().value;
      return next ? { ...next, round: skill.round } : skill;
    }),
  };
}

function markPastLevel({ covered, graph }: { covered: ReadonlySet<string>; graph: PlanGraph }) {
  return {
    ...graph,
    skills: graph.skills.map(({ pastLevel: _marked, ...skill }) =>
      covered.has(skill.skillId) ? { ...skill, pastLevel: true } : skill,
    ),
  };
}

/**
 * A language goal studies the situations from the learner's start up to its aim's band, each at most the size its skill graph gives it (see `capSituations`). `graph` keeps every
 * situation for the plan to save, so a higher aim or a lower level later brings the rest back;
 * `planned` is what the plan lays out.
 */
export function sizeLanguageGraph({
  bands,
  cefrLevels = new Map(),
  courseStart = new Map(),
  goal,
  graph: given,
  keepSkillIds = new Set(),
  settledSkillIds = new Set(),
  start,
  state,
}: {
  bands: ReadonlyMap<string, CourseLevel | null>;
  cefrLevels?: ReadonlyMap<string, CefrLevel>;
  courseStart?: CourseStart;
  goal: { kind: GoalKind };
  graph: PlanGraph;
  /** Situations that stay planned below the learner's level, such as ones they started. */
  keepSkillIds?: ReadonlySet<string>;
  settledSkillIds?: ReadonlySet<string>;
  /** Null for a goal that isn't a language. */
  start: LanguageStart | null;
  /** The aim is a CEFR label, half bands included ("B1+"). */
  state: { goal: Pick<PlanState["goal"], "aim">; settings: Pick<PlanSettings, "stopsAtAim"> };
}): { graph: PlanGraph; planned: PlanGraph } {
  if (goal.kind !== "language" || start === null) {
    return { graph: given, planned: given };
  }

  const graph = followCourse({
    courseStart,
    graph: capSituations({ graph: given, settledSkillIds }),
  });

  // Without an aim, every band from the learner's start on is planned.
  const aimScore = parseCefrScore(state.goal.aim);
  const aim = aimScore === null ? Infinity : getCefrHours(aimScore);
  const aimBand = getBandAt(aim);
  const bandOf = (skill: PlanGraphSkill) => bands.get(skill.skillId) ?? aimBand;

  const { aboveAim, covered } = listLeftOut({
    aim,
    bandOf,
    cefrLevels,
    courseStart,
    coveredKept: new Set([...settledSkillIds, ...keepSkillIds]),
    graph,
    settledSkillIds,
    start,
    stopsAtAim: state.settings.stopsAtAim ?? false,
  });

  const leftOut = new Set([...aboveAim, ...covered]);

  const sized = markPastLevel({ covered, graph });

  return {
    graph: sized,
    planned: { ...sized, skills: sized.skills.filter((skill) => !leftOut.has(skill.skillId)) },
  };
}
