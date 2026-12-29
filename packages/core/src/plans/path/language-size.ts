import { MAX_SITUATION_LESSONS } from "@zoonk/ai/tasks/curriculum/_utils/skill-lessons";
import { type CourseLevel, type GoalKind } from "@zoonk/db";
import { CEFR_LEVELS, parseCefrScore } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import {
  getCefrHours,
  getLanguageStartBand,
  getStartHours,
} from "../../language/aims/language-aims";
import { AIM_BANDS } from "../../language/aims/language-bands";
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

/**
 * A situation teaches what its skill graph says it takes, up to a size a learner gets through before
 * the next one: a graph written before that size could give one 25 lessons. A level's guided hours
 * never stretch it, since they count practice, reviews and calls too. A topic a course outlines is
 * its chapter, which stays whole.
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
 * A language goal with an aim studies the situations from the learner's level up to the aim's
 * band, each at most the size its skill graph gives it (see `capSituations`). `graph` keeps every
 * situation for the plan to save, so a higher aim or a lower level later brings the rest back;
 * `planned` is what the plan lays out.
 */
export function sizeLanguageGraph({
  bands,
  currentLevel,
  goal,
  graph: given,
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
    return { graph: given, planned: given };
  }

  const graph = capSituations({ graph: given, settledSkillIds });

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

  const sized = markPastLevel({ covered, graph });

  return {
    graph: sized,
    planned: { ...sized, skills: sized.skills.filter((skill) => !leftOut.has(skill.skillId)) },
  };
}
