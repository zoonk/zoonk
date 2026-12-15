import { type CourseLevel, type GoalKind } from "@zoonk/db";
import { apportion } from "@zoonk/utils/apportion";
import { CEFR_LEVELS, parseCefrScore } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import {
  getCefrHours,
  getLanguageStartBand,
  getStartHours,
} from "../../language/aims/language-aims";
import { AIM_BANDS } from "../../language/aims/language-bands";
import { getBandRank } from "../../learner/placement/placement-graph";
import { type ExistingPlanItem } from "./plan-items";
import {
  type PlanGraph,
  type PlanGraphSkill,
  type PlanSettings,
  type PlanState,
} from "./plan-state";
import { DEFAULT_LESSON_MINUTES, type PlannerLesson, assignLessonSkills } from "./plan-units";

const MINUTES_PER_HOUR = 60;

// About half of a level's study hours go to new lessons; practice and reviews take the rest.
const LESSON_SHARE = 0.5;

/** The most new lessons a band's hours could hold, which only a narrow gap to the aim ever reaches. */
function getLessonCount(hours: number): number {
  return Math.round((hours * MINUTES_PER_HOUR * LESSON_SHARE) / DEFAULT_LESSON_MINUTES);
}

const BAND_ORDER = [...new Set(Object.values(AIM_BANDS))];

function getBandHours(band: CourseLevel): { from: number; to: number } {
  const levels = CEFR_LEVELS.flatMap((level, score) => (AIM_BANDS[level] === band ? [score] : []));
  const first = Math.min(...levels);

  return { from: first > 0 ? getCefrHours(first - 1) : 0, to: getCefrHours(Math.max(...levels)) };
}

/** The band whose hours reach `hours`, so an aim of A2+ reaches into the intermediate band. */
function getBandAt(hours: number): CourseLevel {
  return BAND_ORDER.find((band) => getBandHours(band).to >= hours) ?? "advanced";
}

/** The hours from the learner's level to the aim that fall in the band's own range. */
function getStudiedHours({ aim, band, start }: { aim: number; band: CourseLevel; start: number }) {
  const { from, to } = getBandHours(band);
  return Math.max(0, Math.min(to, aim) - Math.max(from, start));
}

/**
 * Situations the plan sets aside: those in bands above the aim's, so a trip course never reaches
 * C1 conversations, and those in bands the learner's level already covers when a later band has
 * situations to plan. A situation without a band counts in the aim's.
 */
function listLeftOut({
  aim,
  bandOf,
  coveredKept,
  graph,
  settledSkillIds,
  start,
  stopsAtAim,
}: {
  aim: number;
  bandOf: (skill: PlanGraphSkill) => CourseLevel;
  /** Situations a covered band keeps, such as ones the learner started. */
  coveredKept: ReadonlySet<string>;
  graph: PlanGraph;
  settledSkillIds: ReadonlySet<string>;
  start: number | null;
  stopsAtAim: boolean;
}): { aboveAim: Set<string>; covered: Set<string> } {
  const ceiling = getBandRank(getBandAt(aim));
  const ranks = graph.skills.map((skill) => getBandRank(bandOf(skill)));
  const hasLaterBand = (rank: number) => ranks.some((each) => each > rank && each <= ceiling);

  const isAboveAim = (skill: PlanGraphSkill) =>
    stopsAtAim && getBandRank(bandOf(skill)) > ceiling && !settledSkillIds.has(skill.skillId);

  const startBand = start === null ? null : AIM_BANDS[getLanguageStartBand(start)];

  const isCovered = (skill: PlanGraphSkill) => {
    const band = bandOf(skill);

    return (
      startBand !== null &&
      band !== "overview" &&
      getBandRank(band) < getBandRank(startBand) &&
      hasLaterBand(getBandRank(band)) &&
      !coveredKept.has(skill.skillId)
    );
  };

  const idsWhere = (test: (skill: PlanGraphSkill) => boolean) =>
    new Set(graph.skills.filter((skill) => test(skill)).map((skill) => skill.skillId));

  return { aboveAim: idsWhere(isAboveAim), covered: idsWhere(isCovered) };
}

function getGraphLessons(skill: PlanGraphSkill): number {
  return skill.graphLessons ?? skill.lessons;
}

/**
 * A situation teaches what its skill graph says it takes, and a band's guided hours never stretch
 * it: those hours count practice, reviews and calls too, which every set already brings, and a
 * situation stretched to fill them gets padding lessons a learner doesn't need. The hours only
 * shrink a band when the learner's gap in it is narrower than its situations, such as A2+ to B1:
 * its open situations then share what the hours hold, by graph size, at least one apiece. A band
 * outside the learner's hours keeps its graph sizes.
 */
function resize({
  aim,
  bandOf,
  graph,
  leftOut,
  settledSkillIds,
  start,
}: {
  aim: number;
  bandOf: (skill: PlanGraphSkill) => CourseLevel;
  graph: PlanGraph;
  leftOut: ReadonlySet<string>;
  settledSkillIds: ReadonlySet<string>;
  start: number;
}): PlanGraph {
  const byBand = Map.groupBy(
    graph.skills.filter((skill) => !leftOut.has(skill.skillId)),
    bandOf,
  );

  const sized = new Map(
    [...byBand].flatMap(([band, skills]) => {
      const hours = getLessonCount(getStudiedHours({ aim, band, start }));

      if (hours === 0) {
        return [];
      }

      const open = skills.filter((skill) => !settledSkillIds.has(skill.skillId));
      const own = open.map((skill) => getGraphLessons(skill));

      const settled = skills.reduce(
        (count, skill) => count + (settledSkillIds.has(skill.skillId) ? skill.lessons : 0),
        0,
      );

      const sizes = apportion({
        minimumOneIfPossible: true,
        total: Math.max(
          open.length,
          Math.min(
            hours - settled,
            own.reduce((sum, lessons) => sum + lessons, 0),
          ),
        ),
        weights: own,
      });

      return open.map((skill, index) => [skill.skillId, sizes[index] ?? 1] as const);
    }),
  );

  return {
    ...graph,
    skills: graph.skills.map((skill) => {
      if (settledSkillIds.has(skill.skillId)) {
        return skill;
      }

      const { graphLessons: _graphLessons, ...rest } = skill;
      const own = getGraphLessons(skill);
      const lessons = sized.get(skill.skillId) ?? own;

      return lessons === own ? { ...rest, lessons } : { ...rest, graphLessons: own, lessons };
    }),
  };
}

/** A graph written before every band had situations shows its empty bands as later phases. */
function listUnwrittenBands({
  aim,
  bandOf,
  graph,
  start,
}: {
  aim: number;
  bandOf: (skill: PlanGraphSkill) => CourseLevel;
  graph: PlanGraph;
  start: number;
}): CourseLevel[] {
  const written = new Set(graph.skills.map((skill) => bandOf(skill)));

  return BAND_ORDER.filter(
    (band) => !written.has(band) && getStudiedHours({ aim, band, start }) > 0,
  );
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
 * A language goal with an aim studies the situations from the learner's level up to the aim's
 * band, each at most the size its skill graph gives it (see `resize`). `graph` keeps every
 * situation for the plan to save, so a higher aim or a lower level later brings the rest back;
 * `planned` is what the plan lays out.
 */
export function sizeLanguageGraph({
  bands,
  currentLevel,
  goal,
  graph,
  keepSkillIds = new Set(),
  settledSkillIds = new Set(),
  state,
}: {
  bands: ReadonlyMap<string, CourseLevel | null>;
  currentLevel?: string | null;
  /** Its details hold the level the learner starts from. */
  goal: { details: unknown; kind: GoalKind };
  graph: PlanGraph;
  /** Situations that stay planned below the learner's level, such as ones they started. */
  keepSkillIds?: ReadonlySet<string>;
  settledSkillIds?: ReadonlySet<string>;
  /** The aim is a CEFR label, half bands included ("B1+"). */
  state: { goal: Pick<PlanState["goal"], "aim">; settings: Pick<PlanSettings, "stopsAtAim"> };
}): { graph: PlanGraph; planned: PlanGraph } {
  const aimScore = parseCefrScore(state.goal.aim);

  const start = getStartHours(
    currentLevel ?? (isJsonObject(goal.details) ? goal.details.level : null),
  );

  if (goal.kind !== "language") {
    return { graph, planned: graph };
  }

  if (aimScore === null) {
    const unmarked = markPastLevel({ covered: new Set(), graph });
    return { graph: unmarked, planned: unmarked };
  }

  const aim = getCefrHours(aimScore);
  const aimBand = getBandAt(aim);
  const bandOf = (skill: PlanGraphSkill) => bands.get(skill.skillId) ?? aimBand;

  const { aboveAim, covered } = listLeftOut({
    aim,
    bandOf,
    coveredKept: new Set([...settledSkillIds, ...keepSkillIds]),
    graph,
    settledSkillIds,
    start,
    stopsAtAim: state.settings.stopsAtAim ?? false,
  });

  const leftOut = new Set([...aboveAim, ...covered]);

  const studied = start !== null && aim > start;

  const sized = markPastLevel({
    covered,
    graph: studied ? resize({ aim, bandOf, graph, leftOut, settledSkillIds, start }) : graph,
  });

  const missing = studied ? listUnwrittenBands({ aim, bandOf, graph, start }) : [];

  const skills = sized.skills.filter((skill) => !leftOut.has(skill.skillId));
  const lastPhase = Math.max(-1, ...skills.map((skill) => skill.phase));
  const phases = leftOut.size > 0 ? sized.phases.slice(0, lastPhase + 1) : sized.phases;

  return {
    graph: sized,
    planned: {
      ...sized,
      phases: [
        ...phases,
        ...missing.map((band) => ({
          later: true as const,
          milestone: null,
          name: CEFR_LEVELS.filter((level) => AIM_BANDS[level] === band).join("–"),
        })),
      ],
      skills,
    },
  };
}

function compareCourseOrder(a: PlannerLesson, b: PlannerLesson): number {
  return (
    (a.courseOrder?.phase ?? 0) - (b.courseOrder?.phase ?? 0) ||
    (a.courseOrder?.position ?? 0) - (b.courseOrder?.position ?? 0)
  );
}

/**
 * A situation's chapters are shared by every learner of the course and can hold more lessons than
 * this plan sizes it to, such as a band shrunk to a narrow gap or chapters written for another
 * plan. The plan takes the lessons the learner finished or skipped, then each situation's next
 * lessons in course order up to its size, plus every lesson they asked to go deeper with. A lesson
 * two situations share counts for the one the path assigns it to and is narrowed to it, so the
 * path's own assignment of what's left can't move it; a settled one counts for the situation the
 * learner settled it under, even once it's linked elsewhere, or another situation's credit would
 * leave its own a lesson short. A situation whose course outline is its size keeps it whole.
 */
export function keepSituationLessons<Lesson extends PlannerLesson>({
  graph,
  items,
  lessons,
  settings,
}: {
  graph: PlanGraph;
  items: readonly Pick<ExistingPlanItem, "lessonId" | "skillId" | "status">[];
  lessons: readonly Lesson[];
  settings: Pick<PlanSettings, "deepenings">;
}): Lesson[] {
  const settledUnder = new Map(
    items.flatMap((item) =>
      item.status !== "todo" && item.lessonId ? [[item.lessonId, item.skillId] as const] : [],
    ),
  );

  const settled = new Set(settledUnder.keys());
  const planned = new Set(graph.skills.map((skill) => skill.skillId));

  const pinned = lessons.map((lesson) => {
    const skillId = settledUnder.get(lesson.lessonId);
    return skillId && planned.has(skillId) ? { ...lesson, skillIds: [skillId] } : lesson;
  });

  const deeper = new Set((settings.deepenings ?? []).flatMap((deepening) => deepening.lessonIds));

  const room = new Map(
    graph.skills.flatMap((skill) => (skill.outlined ? [] : [[skill.skillId, skill.lessons]])),
  );

  const assigned = assignLessonSkills({ lessons: pinned, skills: graph.skills });
  const isSettled = (lesson: PlannerLesson) => settled.has(lesson.lessonId);

  const dropped = new Set(
    pinned
      .toSorted((a, b) => Number(isSettled(b)) - Number(isSettled(a)) || compareCourseOrder(a, b))
      .flatMap((lesson) => {
        const skillId = assigned.get(lesson.lessonId) ?? "";
        const left = room.get(skillId);

        if (left === undefined || (deeper.has(lesson.lessonId) && !isSettled(lesson))) {
          return [];
        }

        room.set(skillId, left - 1);
        return left > 0 || isSettled(lesson) ? [] : [lesson.lessonId];
      }),
  );

  return pinned.flatMap((lesson) => {
    const skillId = assigned.get(lesson.lessonId);

    if (dropped.has(lesson.lessonId)) {
      return [];
    }

    return skillId && room.has(skillId)
      ? [
          {
            ...lesson,
            skillIds: lesson.skillIds.filter((each) => each === skillId || !room.has(each)),
          },
        ]
      : [lesson];
  });
}
