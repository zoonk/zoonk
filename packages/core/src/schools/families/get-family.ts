import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeAiChoice, seeAiNoes } from "../ai/family-no";
import { type HomeIdea, getHomeIdea } from "../content/home-idea";
import { seeSharedMarks } from "../marks/shared-marks";
import { listMeetingsTogether } from "../meetings/book-meeting";
import { seeTeachers } from "../messages/write-to-teacher";
import { pickStage } from "../work/old-enough";
import { seeFamily } from "./family-people";
import { listChildren, listQuestions } from "./list-children";
import { seeHomeNeeds } from "./see-home-needs";
import { seeReportWords } from "./see-report";

/** All of a family's children. */
export async function getChildren() {
  "use cache: private";
  return askSchool(listChildren, {});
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

/** What there is to do at home about what this child needs next. Null for a child who needs nothing we wrote. */
async function readHomeIdea(personId: string): Promise<HomeIdea | null> {
  const needs = await askSchool(seeHomeNeeds, { personId });

  if (needs.status !== "ready" || !needs.data) {
    return null;
  }

  const { age, ...asked } = needs.data;
  const stage = pickStage(age);
  return stage === undefined ? null : getHomeIdea({ ...asked, stage });
}

/** With the marks themselves, which say what was shared since the words were written. */
export async function getReport({ personId }: { personId: string }) {
  "use cache: private";

  const [marks, words, atHome] = await Promise.all([
    askSchool(seeSharedMarks, { personId }),
    askSchool(seeReportWords, { personId }),
    readHomeIdea(personId),
  ]);

  if (marks.status !== "ready") {
    return marks;
  }

  const told = words.status === "ready" ? words.data : [];
  return { data: marks.data && { ...marks.data, atHome, words: told }, status: "ready" as const };
}

export async function getTeachers({ personId }: { personId: string }) {
  "use cache: private";
  return askSchool(seeTeachers, { personId });
}

export async function getAiChoice({ personId }: { personId: string }) {
  "use cache: private";
  return askSchool(seeAiChoice, { personId });
}

export async function getAiNoes({ personId }: { personId: string }) {
  "use cache: private";
  return askSchool(seeAiNoes, { personId });
}
