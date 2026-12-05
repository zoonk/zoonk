import {
  type ExamOutline,
  findWrittenTaskArea,
  placeInExam,
} from "@zoonk/ai/tasks/curriculum/exam-outline";
import { followsNotice, matchNoticeAreas } from "../../exams/_utils/match-areas";
import { type PlannedSkillGraph } from "./goal-plan-graph";

type Skill = PlannedSkillGraph["skills"][number];

function isNoticeArea({ area, outline }: { area: string; outline: ExamOutline }): boolean {
  const { matches } = matchNoticeAreas({ areas: [area], subjects: outline.subjects });
  return matches.has(area) || findWrittenTaskArea({ area, outline }) !== null;
}

function mostCommon(areas: readonly string[]): string | null {
  const counts = Map.groupBy(areas, (area) => area);

  return (
    [...counts].reduce<[string, string[]] | null>(
      (best, entry) => (best && best[1].length >= entry[1].length ? best : entry),
      null,
    )?.[0] ?? null
  );
}

function findWrittenPart({ outline, skills }: { outline: ExamOutline; skills: readonly Skill[] }) {
  const sections = [...new Set((outline.writtenTasks ?? []).map((task) => task.section))];
  const [section] = sections;

  if (sections.length !== 1 || !section || !skills.every((skill) => skill.outcome)) {
    return null;
  }

  return placeInExam({ area: section, outline, topics: [] }).area;
}

function findNeighborArea({
  area,
  isInside,
  skills,
}: {
  area: string;
  isInside: (area: string) => boolean;
  skills: readonly Skill[];
}): string | null {
  const own = skills.filter((skill) => skill.area === area);
  const keys = new Set(own.map((skill) => skill.key));

  const dependents = skills.filter((skill) =>
    skill.prerequisites.some((prerequisite) => keys.has(prerequisite)),
  );

  const prerequisites = skills.filter((skill) =>
    own.some((item) => item.prerequisites.includes(skill.key)),
  );

  const inside = (list: readonly Skill[]) =>
    list.flatMap((skill) => (skill.area && isInside(skill.area) ? [skill.area] : []));

  return mostCommon(inside(dependents)) ?? mostCommon(inside(prerequisites));
}

function moveArea({ from, skills, to }: { from: string; skills: readonly Skill[]; to: string }) {
  return skills.map((skill) => (skill.area === from ? { ...skill, area: to } : skill));
}

/**
 * Coverage can skip skills whose area names a subject in another language, or a prerequisite area,
 * so each such area follows where its other skills were placed, the exam's one written part, or
 * the subject the skills around it sit in.
 */
export function settleNoticeAreas({
  before,
  graph,
  outline,
}: {
  before: PlannedSkillGraph;
  graph: PlannedSkillGraph;
  outline: ExamOutline;
}): PlannedSkillGraph {
  const isInside = (area: string) => isNoticeArea({ area, outline });
  const areaBefore = new Map(before.skills.map((skill) => [skill.key, skill.area]));

  const listOutside = (skills: readonly Skill[]) => [
    ...new Set(
      skills.flatMap((skill) => (skill.area && !isInside(skill.area) ? [skill.area] : [])),
    ),
  ];

  const placed = listOutside(graph.skills).reduce((skills, area) => {
    const mates = skills.flatMap((skill) =>
      areaBefore.get(skill.key) === area && skill.area && isInside(skill.area) ? [skill.area] : [],
    );

    const target =
      mostCommon(mates) ??
      findWrittenPart({ outline, skills: skills.filter((skill) => skill.area === area) });

    return target ? moveArea({ from: area, skills, to: target }) : skills;
  }, graph.skills);

  const areas = [...new Set(placed.flatMap((skill) => skill.area || []))];
  const { matches } = matchNoticeAreas({ areas, subjects: outline.subjects });

  if (!followsNotice({ areas, matches })) {
    return placed === graph.skills ? graph : { ...graph, skills: placed };
  }

  const settled = settleByNeighbors({ isInside, listOutside, skills: placed });

  return settled === graph.skills ? graph : { ...graph, skills: settled };
}

function settleByNeighbors({
  isInside,
  listOutside,
  skills,
}: {
  isInside: (area: string) => boolean;
  listOutside: (skills: readonly Skill[]) => string[];
  skills: Skill[];
}): Skill[] {
  const moved = listOutside(skills).reduce((current, area) => {
    const target = findNeighborArea({ area, isInside, skills: current });
    return target ? moveArea({ from: area, skills: current, to: target }) : current;
  }, skills);

  return moved === skills ? skills : settleByNeighbors({ isInside, listOutside, skills: moved });
}
