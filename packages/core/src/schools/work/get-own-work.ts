import "server-only";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { seeReadAloud } from "../reading/read-aloud";
import { seePractice } from "./practice";
import { type HandIn, seeHandIn } from "./see-hand-in";
import { type OwnReply, seeOwnReply } from "./see-own-reply";

type OwnWork = ({ is: "handIn" } & HandIn) | ({ is: "reply" } & Omit<OwnReply, "lessonId">);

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
    return { data: { ...handIn.data, is: "handIn" }, status: "ready" };
  }

  const reply = await askSchool(seeOwnReply, { assignmentId });

  if (reply.status !== "ready") {
    return reply;
  }

  if (!reply.data) {
    return { status: "notFound" };
  }

  const { lessonId: _lessonId, ...said } = reply.data;
  return { data: { ...said, is: "reply" }, status: "ready" };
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
