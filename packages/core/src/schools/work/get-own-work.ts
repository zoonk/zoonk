import "server-only";
import { getLessonNameRows } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { nameCourse } from "../classes/name-courses";
import { seeReadAloud } from "../reading/read-aloud";
import { seePractice } from "./practice";
import { type HandIn, seeHandIn } from "./see-hand-in";
import { type OwnReply, seeOwnReply } from "./see-own-reply";

type OwnWork =
  | ({ is: "handIn" } & HandIn)
  | ({ is: "reply" } & Omit<OwnReply, "lessonId" | "title"> & { title: string });

/** Something a student hands in, or a teacher's words about a lesson or practice they did. */
export async function getOwnWork({
  assignmentId,
}: {
  assignmentId: string;
}): Promise<SchoolAnswer<OwnWork>> {
  "use cache: private";

  const handIn = await askSchool(seeHandIn, { assignmentId });

  if (handIn.status !== "ready") {
    return handIn;
  }

  if (handIn.data) {
    return { data: { ...(await nameCourse(handIn.data)), is: "handIn" }, status: "ready" };
  }

  const reply = await askSchool(seeOwnReply, { assignmentId });

  if (reply.status !== "ready") {
    return reply;
  }

  if (!reply.data) {
    return { status: "notFound" };
  }

  const { lessonId, title, ...said } = reply.data;
  const [lesson] = lessonId ? await getLessonNameRows([lessonId]) : [];
  return { data: { ...said, is: "reply", title: title ?? lesson?.title ?? "" }, status: "ready" };
}

/** A text to read aloud, and how they read before. */
export async function getReadAloud({ assignmentId }: { assignmentId: string }) {
  "use cache: private";

  return askSchool(seeReadAloud, { assignmentId });
}

/** Practice before anything is pressed. */
export async function getPractice({ assignmentId }: { assignmentId: string }) {
  "use cache: private";

  return askSchool(seePractice, { assignmentId });
}
