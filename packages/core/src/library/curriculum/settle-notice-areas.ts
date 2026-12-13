import {
  type ExamOutline,
  findWrittenTaskArea,
  placeInExam,
} from "@zoonk/ai/tasks/curriculum/exam-outline";
import { matchAreasToSubjects } from "../../exams/_utils/match-areas";

/** What settling reads of a skill; every other field is kept as it is. */
export type SettledSkill = {
  area: string | null;
  key: string;
  name: string;
  outcome?: boolean;
  prerequisites: readonly string[];
  topics: readonly string[];
};

type Notice = {
  /** The notice's own name for an area inside it (a section's exact name), or null when outside. */
  placeOf: (area: string) => string | null;
  isOption: (area: string) => boolean;
  /** The plan areas of the exam's written parts, in the notice's order. */
  writtenParts: readonly string[];
  /** The plan area of the one written part a skill's name or area names, if any. */
  partFor: (skill: SettledSkill) => string | null;
  /** The section whose notice topics the skill teaches. */
  byTopics: (skill: SettledSkill) => string | null;
};

function readNotice(outline: ExamOutline): Notice {
  const match = (area: string) =>
    matchAreasToSubjects({ areas: [area], subjects: outline.subjects });

  const toPart = (section: string) => placeInExam({ area: section, outline, topics: [] }).area;
  const sections = [...new Set((outline.writtenTasks ?? []).map((task) => task.section))];

  return {
    byTopics: (skill) =>
      skill.topics.length > 0
        ? placeInExam({ area: "", outline, topics: skill.topics }).area || null
        : null,
    isOption: (area) => {
      const subject = outline.subjects[match(area).get(area) ?? -1];
      return Boolean(subject?.choiceGroup || subject?.onlyFor);
    },
    partFor: (skill) => {
      const written = [skill.name, skill.area ?? ""]
        .map((text) => findWrittenTaskArea({ area: text, outline }))
        .find(Boolean);

      return written ? toPart(written.area) : null;
    },
    placeOf: (area) => {
      const subject = outline.subjects[match(area).get(area) ?? -1];

      if (subject) {
        return subject.name;
      }

      return findWrittenTaskArea({ area, outline }) ? toPart(area) : null;
    },
    writtenParts: [...new Set(sections.map((section) => toPart(section)))],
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

function isOutside({ notice, skill }: { notice: Notice; skill: SettledSkill }): boolean {
  return !skill.area || notice.placeOf(skill.area) === null;
}

/**
 * Written practice belongs only to a written part: the one its task names, else the one its area's
 * other practice went to, else the first. An exam with no written part keeps the old fallback.
 */
function findWrittenPlace({
  notice,
  placedMates,
  skill,
}: {
  notice: Notice;
  placedMates: readonly string[];
  skill: SettledSkill;
}): string | null {
  const parts = notice.writtenParts;

  if (parts.length === 0) {
    return mostCommon(placedMates);
  }

  if (parts.length === 1) {
    return parts[0] ?? null;
  }

  return (
    notice.partFor(skill) ??
    mostCommon(placedMates.filter((area) => parts.includes(area))) ??
    parts[0] ??
    null
  );
}

function findPlace({
  mates,
  notice,
  skill,
  skills,
}: {
  mates: ReadonlyMap<string, string[]>;
  notice: Notice;
  skill: SettledSkill;
  skills: readonly SettledSkill[];
}): string | null {
  const inside = (list: readonly SettledSkill[]) =>
    list.flatMap((item) => (item.area && notice.placeOf(item.area) ? [item.area] : []));

  const dependents = skills.filter((item) => item.prerequisites.includes(skill.key));
  const prerequisites = skills.filter((item) => skill.prerequisites.includes(item.key));
  const placedMates = skill.area ? (mates.get(skill.area) ?? []) : [];

  if (skill.outcome) {
    return findWrittenPlace({ notice, placedMates, skill });
  }

  // An option's skills, and those of a subject only some options sit, are only for learners who
  // pick it, so nothing outside it may need them.
  const fits = (area: string | null) =>
    area !== null && (!notice.isOption(area) || dependents.every((item) => item.area === area));

  return (
    [
      notice.byTopics(skill),
      mostCommon(inside(dependents).filter((area) => fits(area))),
      mostCommon(placedMates),
      mostCommon(inside(prerequisites)),
    ].find((area) => fits(area)) ?? null
  );
}

function settle<Skill extends SettledSkill>({
  mates,
  notice,
  skills,
}: {
  mates: ReadonlyMap<string, string[]>;
  notice: Notice;
  skills: Skill[];
}): Skill[] {
  const moved = skills.map((skill) => {
    const place =
      skill.area && !isOutside({ notice, skill })
        ? notice.placeOf(skill.area)
        : findPlace({ mates, notice, skill, skills });

    return place && place !== skill.area ? { ...skill, area: place } : skill;
  });

  return moved.some((skill, index) => skill !== skills[index])
    ? settle({ mates, notice, skills: moved })
    : skills;
}

export function hasUnplacedAreas(
  outline: ExamOutline,
  skills: readonly { area: string | null }[],
): boolean {
  if (outline.subjects.length === 0) {
    return false;
  }

  const notice = readNotice(outline);
  return skills.some((skill) => !skill.area || notice.placeOf(skill.area) !== skill.area);
}

/**
 * Once a plan follows the notice, every skill goes to one of its sections by the notice's own name:
 * an area that names a section in other words takes the section's name, and a skill coverage
 * skipped goes where the notice topics it teaches are, where the skills that need it sit, where its
 * area's other skills were placed, or where its prerequisites are. Written practice goes only to a
 * written part. Returns the skills in order, the same objects for the ones that stay.
 */
export function settleNoticeAreas<Skill extends SettledSkill>({
  before,
  keepUnplaced = false,
  outline,
  skills,
}: {
  /** A stored plan keeps these until its owed coverage step can place or prune them. */
  keepUnplaced?: boolean;
  before: readonly Pick<SettledSkill, "area" | "key">[];
  outline: ExamOutline;
  skills: readonly Skill[];
}): Skill[] {
  const notice = readNotice(outline);
  const inside = skills.filter((skill) => !isOutside({ notice, skill }));

  if (outline.subjects.length === 0) {
    return [...skills];
  }

  const areaBefore = new Map(before.map((skill) => [skill.key, skill.area]));

  const mates = new Map(
    [...Map.groupBy(inside, (skill) => areaBefore.get(skill.key) ?? "")].map(
      ([area, list]) =>
        [area, list.map((skill) => (skill.area && notice.placeOf(skill.area)) ?? "")] as const,
    ),
  );

  const settled = settle({ mates, notice, skills: [...skills] });
  return keepUnplaced ? settled : settled.filter((skill) => !isOutside({ notice, skill }));
}
