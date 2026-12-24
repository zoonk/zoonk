import "server-only";
import { cacheTag } from "next/cache";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { nameCourses } from "../classes/name-courses";
import { listToday } from "./list-today";
import { seeNewcomer } from "./newcomer";
import { seeClass } from "./see-class";
import { seeStudent, seeStudentFamily, seeStudentLearning } from "./see-student";

/** A teacher's day also shows who took attendance and who joined a class. */
export async function getToday() {
  "use cache: private";

  const answer = await askSchool(listToday, {});

  if (answer.status === "ready") {
    answer.data.schools.forEach(({ id: schoolId }) => {
      cacheTag(
        getSchoolTag({ area: "attendance", schoolId }),
        getSchoolTag({ area: "classes", schoolId }),
      );
    });
  }

  return answer;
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
