import "server-only";
import { type z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { seeClassReading } from "../reading/see-class-reading";
import { seeToCheck } from "./check-work";
import { seeAssignment } from "./see-assignment";
import { seeClassWork } from "./see-class-work";

/** What a class was given. */
export async function getClassWork({ classId }: { classId: string }) {
  "use cache: private";

  return askSchool(seeClassWork, { classId });
}

export type ClassWork = z.output<typeof seeClassWork.output>;

export async function getAssignment({ assignmentId }: { assignmentId: string }) {
  "use cache: private";

  return askSchool(seeAssignment, { assignmentId });
}

export type NamedAssignment = z.output<typeof seeAssignment.output>;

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
