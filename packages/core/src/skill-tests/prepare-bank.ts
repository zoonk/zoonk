import "server-only";
import { type Goal, db } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { type PathItem } from "../plans/path/path-item";
import { library } from "./levels";
import { pickBank } from "./question-bank";
import { type SkillTestTarget } from "./skill-test-contract";

const NEAR_END = 2;

async function activeLevel(goal: Goal, lessons: PathItem[]): Promise<SkillTestTarget | null> {
  const current = lessons.find((row) => row.status === "todo");
  const courseId = goal.primaryCourseId;

  if (!current || !courseId) {
    return null;
  }

  const course = await db.query.courses.findFirst({
    columns: { targetLanguage: true },
    where: { AND: [library(goal.language), { id: courseId }] },
    with: { courseChapters: { columns: { chapterId: true, level: true } } },
  });

  if (!course) {
    return null;
  }

  if (goal.kind === "language") {
    const targetLanguage = course.targetLanguage;

    if (!targetLanguage || !isTTSSupportedLanguage(targetLanguage)) {
      return null;
    }

    const [skills, links] = await Promise.all([
      db.query.skills.findMany({
        columns: { cefrLevel: true, id: true },
        where: { id: { in: lessons.flatMap((row) => row.skillId ?? []) } },
      }),
      db.query.lessonSkills.findMany({
        columns: { lessonId: true },
        orderBy: { skillId: "asc" },
        where: {
          lessonId: { in: lessons.flatMap((row) => row.lessonId ?? []) },
          skill: { cefrLevel: { isNotNull: true } },
        },
        with: { skill: { columns: { cefrLevel: true } } },
      }),
    ]);

    const levels = new Map(skills.map((row) => [row.id, row.cefrLevel]));
    const byLesson = new Map(links.map((row) => [row.lessonId, row.skill.cefrLevel]));

    const levelOf = (row: PathItem) =>
      levels.get(row.skillId ?? "") ?? byLesson.get(row.lessonId ?? "");

    const level = levelOf(current);

    return level && nearEnd(lessons.filter((row) => levelOf(row) === level))
      ? { kind: "languageLevel", level, targetLanguage }
      : null;
  }

  const levels = new Map(course.courseChapters.map((row) => [row.chapterId, row.level]));
  const courseLevel = levels.get(current.chapterId ?? "");

  return courseLevel &&
    courseLevel !== "overview" &&
    nearEnd(lessons.filter((row) => levels.get(row.chapterId ?? "") === courseLevel))
    ? { courseId, courseLevel, kind: "course" }
    : null;
}

function nearEnd(lessons: PathItem[]) {
  return (
    lessons.some((item) => item.status === "done") &&
    lessons.filter((item) => item.status === "todo").length <= NEAR_END
  );
}

export async function prepareBank(goal: Goal, items: PathItem[]) {
  const lessons = items.filter((row) => row.kind === "lesson");

  if (
    (goal.kind !== "learn" && goal.kind !== "language") ||
    !lessons.some((row) => row.status === "done")
  ) {
    return null;
  }

  const target = await activeLevel(goal, lessons);

  if (!target) {
    return null;
  }

  const picked = await pickBank(db, { language: goal.language, moreTime: false, target }, []);
  const request = picked?.request;

  return request && (request.batches.length > 0 || request.languageBatches.length > 0)
    ? request
    : null;
}
