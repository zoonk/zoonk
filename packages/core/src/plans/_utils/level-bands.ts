import { type CourseLevel } from "@zoonk/db";
import { getBandRank } from "../../learner/placement/placement-graph";
import { type OwnLevel } from "../../learner/placement/placement-steps";
import { getSkillArea } from "../path/graph-areas";
import { type PlanGraph } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";

export function getLevelFloor(level: CourseLevel | OwnLevel | null): CourseLevel | null {
  if (level === "intermediate" || level === "advanced") {
    return level;
  }

  return null;
}

function isBelow({ band, floor }: { band: CourseLevel | null | undefined; floor: CourseLevel }) {
  return band !== null && band !== undefined && getBandRank(band) < getBandRank(floor);
}

const PAST_BASICS_FLOOR: CourseLevel = "intermediate";

function keepLevelBands(lessons: readonly PlannerLesson[]): PlannerLesson[] {
  const atLevel = new Set(
    lessons
      .filter((lesson) => !isBelow({ band: lesson.band, floor: PAST_BASICS_FLOOR }))
      .flatMap((lesson) => lesson.skillIds),
  );

  return lessons.filter(
    (lesson) =>
      !isBelow({ band: lesson.band, floor: PAST_BASICS_FLOOR }) ||
      !lesson.skillIds.every((skillId) => atLevel.has(skillId)),
  );
}

export function keepPastBasicsBands({
  graph,
  keepSkillIds = new Set(),
  lessons,
  pastBasicsAreas,
}: {
  graph: PlanGraph;
  keepSkillIds?: ReadonlySet<string>;
  lessons: PlannerLesson[];
  pastBasicsAreas: readonly string[];
}): PlannerLesson[] {
  const areas = new Set(pastBasicsAreas);

  const skillIds = new Set(
    graph.skills
      .filter((skill) => areas.has(getSkillArea(skill)) && !keepSkillIds.has(skill.skillId))
      .map((skill) => skill.skillId),
  );

  if (skillIds.size === 0) {
    return lessons;
  }

  const isPastBasics = (lesson: PlannerLesson) => lesson.skillIds.some((id) => skillIds.has(id));

  const kept = new Set(keepLevelBands(lessons.filter((lesson) => isPastBasics(lesson))));

  return lessons.filter((lesson) => !isPastBasics(lesson) || kept.has(lesson));
}
