import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeLateAttendance } from "./late-attendance";
import { seeRoll } from "./see-roll";
import { seeStudentDays } from "./see-student-days";

export async function getRoll({
  classId,
  day,
  slot,
}: {
  classId: string;
  day?: string;
  slot?: number;
}) {
  "use cache: private";

  return askSchool(seeRoll, { classId, day, slot });
}

export async function getLateAttendance({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeLateAttendance, { schoolId });
}

export async function getStudentDays({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeStudentDays, { personId });
}
