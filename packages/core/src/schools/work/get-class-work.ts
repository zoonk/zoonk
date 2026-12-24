import "server-only";
import { getLessonNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { nameCourse, nameCourses } from "../classes/name-courses";
import { seeClassReading } from "../reading/see-class-reading";
import { seeToCheck } from "./check-work";
import { seeAssignment, seeClassWork } from "./see-class-work";

async function nameLessons<Given extends { lessonId: string | null; title: string | null }>(
  given: readonly Given[],
): Promise<(Omit<Given, "title"> & { title: string })[]> {
  const lessons = await getLessonNameRows(toIdKey(given.map(({ lessonId }) => lessonId)));
  const titles = new Map(lessons.map(({ id, title }) => [id, title]));

  return given.map((one) => ({
    ...one,
    title: one.title ?? (one.lessonId && titles.get(one.lessonId)) ?? "",
  }));
}

/** What a class was given, with lessons by their own names. */
export async function getClassWork({ classId }: { classId: string }) {
  "use cache: private";

  const answer = await askSchool(seeClassWork, { classId });

  if (answer.status !== "ready") {
    return answer;
  }

  const [subjects, work] = await Promise.all([
    nameCourses(answer.data.subjects),
    nameLessons(answer.data.work),
  ]);

  return { ...answer, data: { ...answer.data, subjects, work } };
}

export type ClassWork = Extract<
  Awaited<ReturnType<typeof getClassWork>>,
  { status: "ready" }
>["data"];

export async function getAssignment({ assignmentId }: { assignmentId: string }) {
  "use cache: private";

  const answer = await askSchool(seeAssignment, { assignmentId });

  if (answer.status !== "ready") {
    return answer;
  }

  const [data, [named]] = await Promise.all([nameCourse(answer.data), nameLessons([answer.data])]);
  return { ...answer, data: { ...data, title: named?.title ?? "" } };
}

export type NamedAssignment = Extract<
  Awaited<ReturnType<typeof getAssignment>>,
  { status: "ready" }
>["data"];

/** How a class read the text it was given. */
export async function getClassReading({ assignmentId }: { assignmentId: string }) {
  "use cache: private";

  return askSchool(seeClassReading, { assignmentId });
}

/** `personId` for one student's alone. */
export async function getToCheck(given: { assignmentId: string; personId?: string }) {
  "use cache: private";

  return askSchool(seeToCheck, given);
}
