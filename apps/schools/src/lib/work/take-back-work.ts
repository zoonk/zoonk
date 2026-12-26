import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";

/** Undoes giving work. False once someone opened it, and null when it didn't get through. */
export async function takeBackWork(assignmentId: string): Promise<boolean | null> {
  const answer = await noteAppWrite(
    postToApp<SchoolAnswer<unknown>>({ body: { assignmentId }, path: "/api/take-back-work" }),
  );

  return answer && answer.status === "ready";
}
