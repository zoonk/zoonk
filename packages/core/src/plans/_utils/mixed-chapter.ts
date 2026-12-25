import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isSameNameWord, toNameWords } from "@zoonk/utils/name-words";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { type PlanGraph } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";
import { type SkillCourses } from "./skill-courses";

const MIN_TOPIC_WORD = 4;

type Topic = { id: string; words: Set<string> };

function matchesTopic({
  name,
  tagged,
  title,
  words,
}: {
  name: Set<string>;
  tagged: boolean;
  title: Set<string>;
  words: Set<string>;
}) {
  const shared = name.intersection(words);
  const multiword = [...shared].filter((word) => word.length >= MIN_TOPIC_WORD).length >= 2;

  if (!tagged) {
    return multiword && shared.size === name.size;
  }

  return (
    multiword ||
    [...name.intersection(title)].some(
      (word) =>
        word.length >= MIN_TOPIC_WORD && [...words].some((other) => isSameNameWord(word, other)),
    )
  );
}

function findLessonTopic({
  chapterTitle,
  courseIds,
  lesson,
  links,
  topics,
  skillCourses,
}: {
  chapterTitle: string;
  courseIds: readonly string[];
  lesson: PlannerLesson;
  links: readonly { skillId: string; skill: { name: string } }[];
  topics: readonly Topic[];
  skillCourses: SkillCourses;
}) {
  const direct = links.filter((link) => lesson.skillIds.includes(link.skillId));

  if (direct.length > 0) {
    return direct.length === 1 ? direct[0]?.skillId : undefined;
  }

  const names = links.map((link) => new Set(toNameWords(link.skill.name)));

  const matching = (title: Set<string>) =>
    topics.filter(({ id, words }) => {
      const tagged = lesson.skillIds.includes(id);

      if (!tagged && !skillCourses.get(id)?.some((course) => courseIds.includes(course))) {
        return false;
      }

      return names.some((name) => matchesTopic({ name, tagged, title, words }));
    });

  const chapter = matching(new Set(toNameWords(chapterTitle)));
  const matches = chapter.length > 0 ? chapter : matching(new Set(toNameWords(lesson.title)));

  return matches.length === 1 ? matches[0]?.id : undefined;
}

export async function resolveMixedLessons({
  db,
  graph,
  lessons,
  skillCourses,
  userId,
}: {
  db: TransactionClient;
  graph: PlanGraph;
  lessons: PlannerLesson[];
  skillCourses: SkillCourses;
  userId: string | null;
}): Promise<PlannerLesson[]> {
  const areas = new Map(graph.skills.map((skill) => [skill.skillId, skill.area]));

  const mixed = lessons.filter(
    (lesson) =>
      lesson.chapterId && new Set(lesson.skillIds.flatMap((id) => areas.get(id) ?? [])).size > 1,
  );

  if (mixed.length === 0) {
    return lessons;
  }

  const rows = await db.query.chapterLessons.findMany({
    columns: { chapterId: true, lessonId: true },
    where: {
      chapterId: { in: [...new Set(mixed.flatMap((lesson) => lesson.chapterId ?? []))] },
      lessonId: { in: mixed.map((lesson) => lesson.lessonId) },
    },
    with: {
      chapter: { columns: { title: true }, with: { courses: { columns: { courseId: true } } } },
      lesson: {
        columns: {},
        with: {
          skills: {
            columns: { skillId: true },
            where: { skill: libraryRowsVisibleTo(userId) },
            with: { skill: { columns: { name: true } } },
          },
        },
      },
    },
  });

  const topics = graph.skills
    .filter((skill) => skill.area && !skill.extra && !skill.outcome)
    .map((skill) => ({ id: skill.skillId, words: new Set(toNameWords(skill.name)) }));

  const byPlace = new Map(rows.map((row) => [`${row.chapterId}:${row.lessonId}`, row]));

  return lessons.map((lesson) => {
    const row = byPlace.get(`${lesson.chapterId}:${lesson.lessonId}`);

    if (!row) {
      return lesson;
    }

    const skillId = findLessonTopic({
      chapterTitle: row.chapter.title,
      courseIds: row.chapter.courses.map((course) => course.courseId),
      lesson,
      links: row.lesson.skills,
      skillCourses,
      topics,
    });

    return skillId ? { ...lesson, linkedSkillIds: lesson.skillIds, skillIds: [skillId] } : lesson;
  });
}
