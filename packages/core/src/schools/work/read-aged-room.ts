import { askSchool } from "../access/run-school-capability";
import { getOldest } from "./old-enough";
import { seeToGive } from "./see-to-give";

/** The class something of ours is for, with the age of its oldest student. Null when nothing of ours may go to it. */
export async function readAgedRoom({ classSubjectId }: { classSubjectId: string }) {
  "use cache: private";

  const answer = await askSchool(seeToGive, { classSubjectId });
  const room = answer.status === "ready" ? answer.data : null;
  const age = room?.hasLessons ? getOldest(room) : null;
  return room && age !== null ? { age, room } : null;
}
