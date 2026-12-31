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
import { type PlannerLesson } from "./plan-units";

const BAND_ORDER = [...new Set(Object.values(AIM_BANDS))];

/** The band whose hours reach `hours`, so an aim of A2+ reaches into the intermediate band. */
function getBandAt(hours: number): CourseLevel {
  const reaches = (band: CourseLevel) =>
    CEFR_LEVELS.some((level, score) => AIM_BANDS[level] === band && getCefrHours(score) >= hours);

  return BAND_ORDER.find((band) => reaches(band)) ?? "advanced";
}

/** The lessons of the learner's course on each side of their start (`splitAtStart`). */
type CourseSides = { ahead: readonly PlannerLesson[]; passed: readonly PlannerLesson[] };

/** The aim is a CEFR label, half bands included ("B1+"). */
type AimState = {
  goal: Pick<PlanState["goal"], "aim">;
  settings: Pick<PlanSettings, "stopsAtAim">;
};

/** Without an aim, every band from the learner's start on is planned. */
function getAimHours({ goal }: AimState): number {
  const score = parseCefrScore(goal.aim);
  return score === null ? Infinity : getCefrHours(score);
}

/**
 * Without the chapters above the aim, which a situation taught below them too would bring in. One
 * taught nowhere else keeps its own.
 */
export function keepWithinAim({
  lessons,
  state,
}: {
  lessons: readonly PlannerLesson[];
  state: AimState;
}): PlannerLesson[] {
  const ceiling = getBandRank(getBandAt(getAimHours(state)));

  const isWithin = ({ band }: PlannerLesson) =>
    !state.settings.stopsAtAim || !band || getBandRank(band) <= ceiling;

  const taught = new Set(
    lessons.filter((lesson) => isWithin(lesson)).flatMap((lesson) => lesson.skillIds),
  );

  return lessons.filter(
    (lesson) => isWithin(lesson) || !lesson.skillIds.some((id) => taught.has(id)),
  );
}

function listTaught(lessons: readonly PlannerLesson[] = []): Set<string> {
  return new Set(lessons.flatMap((lesson) => (lesson.chapterId ? lesson.skillIds : [])));
}

/**
 * The beginner situations a learner past A1 passes over while no chapter of their course teaches
 * them. One the course will teach goes by its own level, and a course nobody has outlined leaves it
 * to the order of the graph its chapters will be written from.
 */
function listPassedInBand({
  cefrLevels,
  hasCourse,
  skillIds,
}: {
  cefrLevels: ReadonlyMap<string, CefrLevel>;
  hasCourse: boolean;
  skillIds: readonly string[];
}): Set<string> {
  if (hasCourse) {
    return new Set(skillIds.filter((id) => cefrLevels.get(id) === "A1"));
  }

  const levels = skillIds.map((id) => {
    const level = cefrLevels.get(id);
    return level ? [level] : [];
  });

  return new Set(skillIds.slice(0, countPassedChapters(levels)));
}

/**
 * Situations the plan sets aside: those in bands above the aim's, so a trip course never reaches
 * C1 conversations, and those before the learner's start when there's something past them to plan:
 * taught only by chapters they passed over, or below their level while no chapter teaches it. A
 * situation without a band counts in the aim's.
 */
function listLeftOut({
  aim,
  bandOf,
  cefrLevels,
  coveredKept,
  graph,
  settledSkillIds,
  sides,
  start,
  stopsAtAim,
}: {
  aim: number;
  bandOf: (skill: PlanGraphSkill) => CourseLevel;
  cefrLevels: ReadonlyMap<string, CefrLevel>;
  /** Situations kept before the start, such as ones the learner asked for. */
  coveredKept: ReadonlySet<string>;
  graph: PlanGraph;
  sides: CourseSides | null;
  settledSkillIds: ReadonlySet<string>;
  start: LanguageStart;
  stopsAtAim: boolean;
}): { aboveAim: Set<string>; covered: Set<string>; hasLater: boolean } {
  const ceiling = getBandRank(getBandAt(aim));

  const isAboveAim = (skill: PlanGraphSkill) =>
    stopsAtAim && getBandRank(bandOf(skill)) > ceiling && !settledSkillIds.has(skill.skillId);

  const startBand = AIM_BANDS[start];

  const passed =
    start === "A2"
      ? listPassedInBand({
          cefrLevels,
          hasCourse: sides !== null,
          skillIds: graph.skills.flatMap((skill) =>
            bandOf(skill) === startBand ? [skill.skillId] : [],
          ),
        })
      : new Set<string>();

  const taught = { ahead: listTaught(sides?.ahead), passed: listTaught(sides?.passed) };

  const isBeforeStart = (skill: PlanGraphSkill) => {
    const band = bandOf(skill);

    if (taught.ahead.has(skill.skillId) || taught.passed.has(skill.skillId)) {
      return !taught.ahead.has(skill.skillId);
    }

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

  return { aboveAim: idsWhere(isAboveAim), covered: idsWhere(isCovered), hasLater };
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
 * `planned` is what the plan lays out. Without anything `hasLater`, past the start and up to the aim,
 * it starts at the beginning after all.
 */
export function sizeLanguageGraph({
  bands,
  cefrLevels = new Map(),
  goal,
  graph: given,
  keepSkillIds = new Set(),
  settledSkillIds = new Set(),
  sides = null,
  start,
  state,
}: {
  bands: ReadonlyMap<string, CourseLevel | null>;
  cefrLevels?: ReadonlyMap<string, CefrLevel>;
  goal: { kind: GoalKind };
  graph: PlanGraph;
  /** Situations that stay planned below the learner's level, such as ones they asked for. */
  keepSkillIds?: ReadonlySet<string>;
  settledSkillIds?: ReadonlySet<string>;
  /** Null for a learner from zero, and while their course has too few chapters to say. */
  sides?: CourseSides | null;
  /** Null for a goal that isn't a language. */
  start: LanguageStart | null;
  state: AimState;
}): { graph: PlanGraph; hasLater: boolean; planned: PlanGraph } {
  if (goal.kind !== "language" || start === null) {
    return { graph: given, hasLater: true, planned: given };
  }

  const graph = capSituations({ graph: given, settledSkillIds });

  const aim = getAimHours(state);
  const aimBand = getBandAt(aim);
  const bandOf = (skill: PlanGraphSkill) => bands.get(skill.skillId) ?? aimBand;

  const { aboveAim, covered, hasLater } = listLeftOut({
    aim,
    bandOf,
    cefrLevels,
    coveredKept: new Set([...settledSkillIds, ...keepSkillIds]),
    graph,
    settledSkillIds,
    sides,
    start,
    stopsAtAim: state.settings.stopsAtAim ?? false,
  });

  const leftOut = new Set([...aboveAim, ...covered]);

  const sized = markPastLevel({ covered, graph });

  return {
    graph: sized,
    hasLater,
    planned: { ...sized, skills: sized.skills.filter((skill) => !leftOut.has(skill.skillId)) },
  };
}
