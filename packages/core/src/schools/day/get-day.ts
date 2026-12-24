import "server-only";
import { cacheTag } from "next/cache";
import { toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { nameCourses } from "../classes/name-courses";
import { listItemNames } from "../library/shared-items";
import { type Today, listToday } from "./list-today";
import { seeNewcomer } from "./newcomer";
import { seeClass } from "./see-class";
import { seeStudent, seeStudentFamily, seeStudentLearning } from "./see-student";

/** Each planned class by what it's on. */
async function namePlans(today: Today): Promise<Today> {
  const { meetings, next } = today;
  const planned = [...meetings, ...(next ? [next] : [])].flatMap(({ plans }) => plans);
  const names = await listItemNames(toIdKey(planned.map(({ itemId }) => itemId)));

  const named = <Meeting extends { plans: Today["meetings"][number]["plans"] }>(
    meeting: Meeting,
  ): Meeting => ({
    ...meeting,
    plans: meeting.plans.map((plan) => ({
      ...plan,
      title: names.find(({ id }) => id === plan.itemId)?.title ?? null,
    })),
  });

  return {
    ...today,
    meetings: meetings.map((meeting) => named(meeting)),
    next: next && named(next),
  };
}

/** A teacher's day also shows who took attendance, who joined a class and what waits to be read. */
export async function getToday() {
  "use cache: private";

  const answer = await askSchool(listToday, {});

  if (answer.status !== "ready") {
    return answer;
  }

  answer.data.schools.forEach(({ id: schoolId }) => {
    cacheTag(
      getSchoolTag({ area: "attendance", schoolId }),
      getSchoolTag({ area: "classes", schoolId }),
      getSchoolTag({ area: "work", schoolId }),
    );
  });

  return { ...answer, data: await namePlans(answer.data) };
}

export async function getClass({ classId }: { classId: string }) {
  "use cache: private";

  const answer = await askSchool(seeClass, { classId });

  return answer.status === "ready"
    ? { ...answer, data: { ...answer.data, subjects: await nameCourses(answer.data.subjects) } }
    : answer;
}

export async function getStudent({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeStudent, { personId });
}

export async function getStudentLearning({ personId }: { personId: string }) {
  "use cache: private";

  const answer = await askSchool(seeStudentLearning, { personId });

  return answer.status === "ready"
    ? { ...answer, data: { ...answer.data, subjects: await nameCourses(answer.data.subjects) } }
    : answer;
}

export async function getStudentFamily({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeStudentFamily, { personId });
}

export async function getNewcomer({ enrollmentId }: { enrollmentId: string }) {
  "use cache: private";

  return askSchool(seeNewcomer, { enrollmentId });
}
