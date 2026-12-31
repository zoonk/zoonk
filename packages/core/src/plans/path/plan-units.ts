import { type CourseLevel } from "@zoonk/db";
import { apportion } from "@zoonk/utils/apportion";
import { followCourseLessonOrder, keepCourseLevels } from "./course-unit-order";
import { type PlanGraphSkill } from "./plan-state";
import { countStandInLessons } from "./stand-in-size";

export type PlannerLesson = {
  courseOrder?: { round: number; position: number };
  band?: CourseLevel | null;
  chapterId: string | null;
  lessonId: string;
  linkedSkillIds?: readonly string[];
  minutes: number;
  /**
   * Teaches signs of a language's script at the end of its chapter. It comes on top of the topic's
   * size and keeps its place in the path, since each builds on the signs of the ones before.
   */
  reading?: true;
  /** Ends its language chapter by playing what the other lessons taught (`listSituations`). */
  scene?: true;
  skillIds: readonly string[];
  title: string;
};

export type UnitSkill = {
  domain?: PlanGraphSkill["domain"];
  index?: number;
  lessons: number;
  name: string;
  outlined?: boolean;
  round: number;
  skillId: string;
};

export type QueueUnit = {
  chapterId: string | null;
  key: string;
  lessonId: string | null;
  lessons?: number;
  round: number;
  skillId: string | null;
  title: string;
};

/**
 * The single estimate every plan and session uses for a lesson not written yet; written lessons
 * keep their own.
 */
export const DEFAULT_LESSON_MINUTES = 4;

export function getLessonKey(lessonId: string) {
  return `lesson:${lessonId}`;
}

export function getSkillKey(skillId: string) {
  return `skill:${skillId}`;
}

function toLessonUnit({
  lesson,
  skill,
  teaches,
}: {
  lesson: PlannerLesson;
  skill: UnitSkill;
  teaches: UnitSkill;
}): QueueUnit {
  return {
    chapterId: lesson.chapterId,
    key: getLessonKey(lesson.lessonId),
    lessonId: lesson.lessonId,
    round: lesson.courseOrder?.round ?? skill.round,
    skillId: teaches.skillId,
    title: lesson.title,
  };
}

function toPlaceholderUnit({ lessons, skill }: { lessons: number; skill: UnitSkill }) {
  return {
    chapterId: null,
    key: getSkillKey(skill.skillId),
    lessonId: null,
    lessons,
    round: skill.round,
    skillId: skill.skillId,
    title: skill.name,
  } satisfies QueueUnit;
}

export function assignLessonSkills({
  lessons,
  skills,
}: {
  lessons: readonly Pick<PlannerLesson, "chapterId" | "lessonId" | "linkedSkillIds" | "skillIds">[];
  skills: readonly Pick<UnitSkill, "domain" | "index" | "lessons" | "skillId">[];
}): Map<string, string> {
  const order = new Map(skills.map((skill, position) => [skill.skillId, skill.index ?? position]));

  const sizes = new Map(
    skills.map((skill) => [skill.skillId, skill.domain?.estimate ?? skill.lessons]),
  );

  const taughtBy = lessons.map((lesson) => ({
    chapterId: lesson.chapterId,
    lessonId: lesson.lessonId,
    skillIds: (lesson.linkedSkillIds ?? lesson.skillIds)
      .filter((skillId) => order.has(skillId))
      .toSorted((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)),
  }));

  const single = new Map(
    taughtBy.flatMap((lesson) =>
      lesson.skillIds.length === 1 ? [[lesson.lessonId, lesson.skillIds[0] ?? ""] as const] : [],
    ),
  );

  const alone = Map.groupBy([...single.values()], (skillId) => skillId);

  const groups = Map.groupBy(
    taughtBy.filter((lesson) => lesson.skillIds.length > 1),
    (lesson) => `${lesson.chapterId ?? ""}:${lesson.skillIds.join("+")}`,
  );

  const shared = [...groups.values()].flatMap((group) => {
    const skillIds = group[0]?.skillIds ?? [];

    const counts = apportion({
      minimumOneIfPossible: true,
      total: group.length,
      weights: skillIds.map((skillId) =>
        Math.max(1, (sizes.get(skillId) ?? 1) - (alone.get(skillId)?.length ?? 0)),
      ),
    });

    const runs = skillIds.flatMap((skillId, index) =>
      Array.from({ length: counts[index] ?? 0 }, () => skillId),
    );

    return group.map((lesson, position) => [lesson.lessonId, runs[position] ?? ""] as const);
  });

  const assigned = new Map([...single, ...shared.filter(([, skillId]) => skillId)]);

  // Keep the full chapter's proportions for neighbors whose subject is still ambiguous.
  lessons.forEach((lesson) => {
    if (lesson.linkedSkillIds) {
      const [topic] = lesson.skillIds;

      if (topic && order.has(topic)) {
        assigned.set(lesson.lessonId, topic);
      } else {
        assigned.delete(lesson.lessonId);
      }
    }
  });

  return assigned;
}

function countAssigned(teaching: ReadonlyMap<string, string>): Map<string, number> {
  return [...teaching.values()].reduce(
    (counts, skillId) => counts.set(skillId, (counts.get(skillId) ?? 0) + 1),
    new Map<string, number>(),
  );
}

export function getStandInLessons({
  lessons,
  skills,
}: {
  lessons: readonly Pick<PlannerLesson, "chapterId" | "lessonId" | "skillIds">[];
  skills: readonly Pick<UnitSkill, "domain" | "index" | "lessons" | "outlined" | "skillId">[];
}): Map<string, number> {
  const taught = countAssigned(assignLessonSkills({ lessons, skills }));

  return new Map(
    skills.map((skill) => [
      skill.skillId,
      countStandInLessons({
        domain: skill.domain,
        lessons: skill.lessons,
        outlined: skill.outlined,
        taught: taught.get(skill.skillId) ?? 0,
      }),
    ]),
  );
}

function getPlannedSkillId({
  lesson,
  place,
  prerequisites,
  skills,
  teaches,
}: {
  lesson: PlannerLesson;
  place: ReadonlyMap<string, number>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  skills: readonly UnitSkill[];
  teaches: string | undefined;
}): string | undefined {
  const first = skills.find((skill) => lesson.skillIds.includes(skill.skillId))?.skillId;
  const firstPlace = place.get(first ?? "") ?? 0;

  const buildsOnLater = (prerequisites.get(teaches ?? "") ?? []).some(
    (skillId) => (place.get(skillId) ?? -1) > firstPlace,
  );

  return buildsOnLater ? teaches : first;
}

export function buildLessonUnits({
  lessons,
  preserveCourseOrder = false,
  prerequisites = new Map(),
  skills,
}: {
  lessons: readonly PlannerLesson[];
  preserveCourseOrder?: boolean;
  prerequisites?: ReadonlyMap<string, readonly string[]>;
  skills: readonly UnitSkill[];
}): QueueUnit[] {
  const bySkillId = new Map(skills.map((skill) => [skill.skillId, skill]));
  const teaching = assignLessonSkills({ lessons, skills });
  const counts = countAssigned(teaching);
  const place = new Map(skills.map((skill, index) => [skill.skillId, index]));
  const firstSkill = new Map<string, string>();

  lessons.forEach((lesson) => {
    const skillId = getPlannedSkillId({
      lesson,
      place,
      prerequisites,
      skills,
      teaches: teaching.get(lesson.lessonId),
    });

    if (skillId && !firstSkill.has(lesson.lessonId)) {
      firstSkill.set(lesson.lessonId, skillId);
    }
  });

  // One pass: filtering every lesson for each skill cost a real-size exam a twentieth of each
  // build.
  const byFirstSkill = Map.groupBy(lessons, (lesson) => firstSkill.get(lesson.lessonId));

  const units = skills.flatMap((skill) => {
    const own = (byFirstSkill.get(skill.skillId) ?? [])
      .filter((lesson) => lesson.skillIds.includes(skill.skillId))
      .map((lesson) =>
        toLessonUnit({
          lesson,
          skill,
          teaches: bySkillId.get(teaching.get(lesson.lessonId) ?? "") ?? skill,
        }),
      );

    const missing = countStandInLessons({
      domain: skill.domain,
      lessons: skill.lessons,
      outlined: skill.outlined,
      taught: counts.get(skill.skillId) ?? 0,
    });

    return missing > 0 ? [...own, toPlaceholderUnit({ lessons: missing, skill })] : own;
  });

  return preserveCourseOrder
    ? followCourseLessonOrder({ lessons, units })
    : keepCourseLevels({ lessons, units });
}
