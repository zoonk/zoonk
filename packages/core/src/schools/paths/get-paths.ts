import "server-only";
import { type z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { seeClassPaths } from "./see-class-paths";
import { seeNextStop } from "./see-next-stop";
import { seeStudentSkill } from "./see-student-skill";
import { seeStudentWork } from "./see-student-work";

/** Who in a class needs a path, and how far along the others are. */
export async function getClassPaths({ classId }: { classId: string }) {
  "use cache: private";

  return askSchool(seeClassPaths, { classId });
}

export type ClassPaths = z.output<typeof seeClassPaths.output>;

/** What a student did, and the path they're on. */
export async function getStudentWork({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeStudentWork, { personId });
}

export type StudentWorkView = z.output<typeof seeStudentWork.output>;
export type { SeenPath } from "./see-student-work";

/** What a student said the last times they were asked about one skill. */
export async function getStudentSkill(asked: { personId: string; skillId: string }) {
  "use cache: private";

  return askSchool(seeStudentSkill, asked);
}

export type StudentSkillView = NonNullable<z.output<typeof seeStudentSkill.output>>;

/** What comes after an activity of whoever is asking. Null for work that's on no path. */
export async function getNextStop({ assignmentId }: { assignmentId: string }) {
  "use cache: private";

  const answer = await askSchool(seeNextStop, { assignmentId });
  return answer.status === "ready" ? answer.data : null;
}

export type NextStop = NonNullable<z.output<typeof seeNextStop.output>>["next"];
