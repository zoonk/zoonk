import "server-only";
import { cacheTag } from "next/cache";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { listToday } from "./list-today";
import { seeNewcomer } from "./newcomer";
import { seeClass } from "./see-class";
import { seeStudent, seeStudentFamily, seeStudentLearning } from "./see-student";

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

  return answer;
}

export async function getClass({ classId }: { classId: string }) {
  "use cache: private";

  return askSchool(seeClass, { classId });
}

export async function getStudent({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeStudent, { personId });
}

export async function getStudentLearning({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeStudentLearning, { personId });
}

export async function getStudentFamily({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeStudentFamily, { personId });
}

export async function getNewcomer({ enrollmentId }: { enrollmentId: string }) {
  "use cache: private";

  return askSchool(seeNewcomer, { enrollmentId });
}
