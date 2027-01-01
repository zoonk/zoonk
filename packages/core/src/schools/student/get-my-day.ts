import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { cacheLife } from "next/cache";
import { z } from "zod";
import { getLessonNameRows, getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { loadCourseUnits } from "../../library/courses/load-course-lessons";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { listLessonPictures } from "../../library/lessons/list-lesson-pictures";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { readSharedLibrary } from "../access/shared-library";
import { listItemNames } from "../library/shared-items";
import { defineSchoolTask } from "../phone/define-school-task";
import { listLessonsOfItems } from "../work/class-place";
import { studentDaySchema } from "./day-contract";
import { type MyWork, listMyWork, myWorkSchema } from "./list-my-work";
import { type Library, type StudentCourse, planDay } from "./plan-day";

const EMPTY_COURSE: StudentCourse = { stage: null as ContentStage | null, units: [] };

/** Everyone's: a lesson added to a course shows within the hour. */
export async function getCourseUnits(courseId: string): Promise<StudentCourse> {
  "use cache";
  cacheLife("hours");

  return (await loadCourseUnits(courseId)) ?? EMPTY_COURSE;
}

async function getLessonsOfItems(itemIds: string[]) {
  "use cache";
  cacheLife("hours");

  return readSharedLibrary((db) => listLessonsOfItems({ db, itemIds }));
}

/** What the lessons they were given are called, and how long each takes. */
export async function getWorkLessons({ work }: Pick<MyWork, "work">): Promise<Library["lessons"]> {
  const lessonIds = toIdKey(work.map(({ lessonId }) => lessonId));

  const [lessons, pictures] = await Promise.all([
    getLessonNameRows(lessonIds),
    listLessonPictures(lessonIds),
  ]);

  return new Map(
    lessons.map(({ estimatedMinutes: minutes, id, title }) => [
      id,
      { minutes, picture: pictures.get(id) ?? null, title },
    ]),
  );
}

/** What their paths are for. */
async function getPathGoals({ work }: Pick<MyWork, "work">): Promise<Library["skills"]> {
  const skillIds = toIdKey(work.map(({ path }) => path?.goalSkillId));

  const [names, pictures] =
    skillIds.length > 0
      ? await Promise.all([getSkillNameRows(skillIds), listSkillPictures(skillIds)])
      : [[], new Map<string, LessonIcon>()];

  return new Map(names.map(({ id, name }) => [id, { name, picture: pictures.get(id) ?? null }]));
}

/** What the library says of everything this student was given. */
export async function getMyLibrary(mine: MyWork): Promise<Library> {
  const courseIds = toIdKey(mine.subjects.map(({ courseId }) => courseId));

  const itemIds = toIdKey(
    mine.subjects.flatMap(({ taught }) => taught.flatMap((session) => session.itemIds)),
  );

  const away = new Set(mine.awayOn);

  const topicIds = toIdKey(
    mine.subjects.flatMap(({ taught }) =>
      taught.flatMap((session) => (away.has(session.day) ? session.topicIds : [])),
    ),
  );

  const [courses, taught, lessons, topics, skills] = await Promise.all([
    Promise.all(courseIds.map(async (id) => [id, await getCourseUnits(id)] as const)),
    itemIds.length > 0 ? getLessonsOfItems(itemIds) : [],
    getWorkLessons(mine),
    topicIds.length > 0 ? listItemNames(topicIds) : [],
    getPathGoals(mine),
  ]);

  const byItem = Map.groupBy(taught, ({ itemId }) => itemId);

  return {
    courses: new Map(courses),
    lessons,
    lessonsOfItem: new Map(
      [...byItem].map(([id, rows]) => [id, rows.map(({ lessonId }) => lessonId)]),
    ),
    skills,
    topics: new Map(topics.map(({ id, ...topic }) => [id, topic])),
  };
}

const myDaySchema = z.object({
  day: studentDaySchema,
  events: myWorkSchema.shape.events,
  languages: myWorkSchema.shape.languages,
  today: myWorkSchema.shape.today,
});

/** A student's Today, and what they missed when they were away. */
export async function getMyDay(): Promise<SchoolAnswer<z.output<typeof myDaySchema>>> {
  "use cache: private";

  const answer = await askSchool(listMyWork, {});

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: mine } = answer;
  const { events, languages, today } = mine;
  const library = await getMyLibrary(mine);

  return { data: { day: planDay({ library, mine }), events, languages, today }, status: "ready" };
}

export const openMyDay = defineSchoolTask({
  input: z.strictObject({}),
  name: "openMyDay",
  output: myDaySchema,
  run: getMyDay,
});
