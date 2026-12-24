import "server-only";
import { getLessonNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { listMeetingsTogether } from "../meetings/book-meeting";
import { seeTeachers } from "../messages/write-to-teacher";
import { seeFamily } from "./family-people";
import { type FamilyChild, listChildren, listQuestions } from "./list-children";

/** All of a family's children, each lesson they were given by its own title. */
export async function getChildren(): Promise<SchoolAnswer<FamilyChild[]>> {
  "use cache: private";

  const answer = await askSchool(listChildren, {});

  if (answer.status !== "ready") {
    return answer;
  }

  const lessonIds = answer.data.flatMap(({ coming }) => coming.map(({ lessonId }) => lessonId));
  const lessons = await getLessonNameRows(toIdKey(lessonIds));
  const titles = new Map(lessons.map(({ id, title }) => [id, title]));

  return {
    data: answer.data.map((child) => ({
      ...child,
      coming: child.coming.map((one) => ({
        ...one,
        title: one.title ?? titles.get(one.lessonId ?? "") ?? null,
      })),
    })),
    status: "ready",
  };
}

export async function getQuestions() {
  "use cache: private";
  return askSchool(listQuestions, {});
}

export async function getMeetingsTogether() {
  "use cache: private";
  return askSchool(listMeetingsTogether, {});
}

export async function getFamily({ personId }: { personId: string }) {
  "use cache: private";
  return askSchool(seeFamily, { personId });
}

export async function getTeachers({ personId }: { personId: string }) {
  "use cache: private";
  return askSchool(seeTeachers, { personId });
}
