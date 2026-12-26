import "server-only";
import { askOwn } from "@zoonk/core/teams/access/run-own-capability";
import { seeLeaving } from "@zoonk/core/teams/leaving/see-leaving";
import { seeReturns } from "@zoonk/core/teams/lessons/returns";
import { seeCourse } from "@zoonk/core/teams/lessons/see-course";
import { seeLesson } from "@zoonk/core/teams/lessons/see-lesson";
import { seeLessonToCome } from "@zoonk/core/teams/lessons/see-lesson-to-come";
import { seeMyCourses } from "@zoonk/core/teams/today/see-my-courses";

export async function getMyCourses(company: string) {
  "use cache: private";
  return askOwn(seeMyCourses, { company, input: {} });
}

export async function getGivenCourse({ company, givenId }: { company: string; givenId: string }) {
  "use cache: private";
  return askOwn(seeCourse, { company, input: { givenId } });
}

export async function getGivenLesson({
  company,
  givenId,
  lessonId,
}: {
  company: string;
  givenId: string;
  lessonId: string;
}) {
  "use cache: private";
  return askOwn(seeLesson, { company, input: { givenId, lessonId } });
}

export async function getLessonToCome({
  company,
  givenId,
  lessonId,
}: {
  company: string;
  givenId: string;
  lessonId: string;
}) {
  "use cache: private";
  return askOwn(seeLessonToCome, { company, input: { givenId, lessonId } });
}

export async function getLeaving(company: string) {
  "use cache: private";
  return askOwn(seeLeaving, { company, input: {} });
}

export async function getReturns(company: string) {
  "use cache: private";
  return askOwn(seeReturns, { company, input: {} });
}
