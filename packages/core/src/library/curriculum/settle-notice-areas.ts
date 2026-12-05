import {
  type ExamOutline,
  findWrittenTaskArea,
  placeInExam,
} from "@zoonk/ai/tasks/curriculum/exam-outline";
import { matchNoticeAreas } from "../../exams/_utils/match-areas";
import { type PlannedSkillGraph } from "./goal-plan-graph";

type Skill = PlannedSkillGraph["skills"][number];

type Notice = {
  isInside: (area: string) => boolean;
  isOption: (area: string) => boolean;
  writtenPart: string | null;
};

function readNotice(outline: ExamOutline): Notice {
  const match = (area: string) => matchNoticeAreas({ areas: [area], subjects: outline.subjects });
  const sections = [...new Set((outline.writtenTasks ?? []).map((task) => task.section))];
  const [section] = sections;

  return {
    isInside: (area) =>
      match(area).matches.has(area) || findWrittenTaskArea({ area, outline }) !== null,
    isOption: (area) => Boolean(outline.subjects[match(area).named.get(area) ?? -1]?.choiceGroup),
    writtenPart:
      sections.length === 1 && section
        ? placeInExam({ area: section, outline, topics: [] }).area
        : null,
  };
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

function isOutside({ notice, skill }: { notice: Notice; skill: Skill }): boolean {
  return !skill.area || !notice.isInside(skill.area);
}

function findPlace({
  mates,
  notice,
  skill,
  skills,
}: {
  mates: ReadonlyMap<string, string[]>;
  notice: Notice;
  skill: Skill;
  skills: readonly Skill[];
}): string | null {
  const inside = (list: readonly Skill[]) =>
    list.flatMap((item) => (item.area && notice.isInside(item.area) ? [item.area] : []));

  const dependents = skills.filter((item) => item.prerequisites.includes(skill.key));
  const prerequisites = skills.filter((item) => skill.prerequisites.includes(item.key));
  const placedMates = skill.area ? (mates.get(skill.area) ?? []) : [];

  if (skill.outcome) {
    return notice.writtenPart ?? mostCommon(placedMates);
  }

  // An option's skills are only for learners who pick it, so nothing outside it may need them.
  const fits = (area: string | null) =>
    area !== null && (!notice.isOption(area) || dependents.every((item) => item.area === area));

  return (
    [
      mostCommon(inside(dependents).filter((area) => fits(area))),
      mostCommon(placedMates),
      mostCommon(inside(prerequisites)),
    ].find((area) => fits(area)) ?? null
  );
}

function settle({
  mates,
  notice,
  skills,
}: {
  mates: ReadonlyMap<string, string[]>;
  notice: Notice;
  skills: Skill[];
}): Skill[] {
  const moved = skills.map((skill) => {
    const place = isOutside({ notice, skill }) ? findPlace({ mates, notice, skill, skills }) : null;
    return place ? { ...skill, area: place } : skill;
  });

  return moved.some((skill, index) => skill !== skills[index])
    ? settle({ mates, notice, skills: moved })
    : skills;
}

/**
 * Coverage can skip skills whose area names a subject in another language, or a prerequisite, so
 * once a plan follows the notice each one goes where the skills that need it sit, where its area's
 * other skills were placed, or into the exam's one written part.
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
  const notice = readNotice(outline);
  const inside = graph.skills.filter((skill) => !isOutside({ notice, skill }));

  // A plan that keeps its own topics, such as one from the learner's material, isn't regrouped.
  if (inside.length * 2 < graph.skills.length) {
    return graph;
  }

  const areaBefore = new Map(before.skills.map((skill) => [skill.key, skill.area]));

  const mates = new Map(
    [...Map.groupBy(inside, (skill) => areaBefore.get(skill.key) ?? "")].map(
      ([area, list]) => [area, list.map((skill) => skill.area ?? "")] as const,
    ),
  );

  const skills = settle({ mates, notice, skills: graph.skills });

  return skills === graph.skills ? graph : { ...graph, skills };
}
