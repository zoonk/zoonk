import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import { type saveMarks } from "@zoonk/core/schools/marks/save-marks";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { type z } from "zod";

/** Null when it didn't get through, so the school may have them or not. */
export function sendMarks(
  body: z.input<typeof saveMarks.input>,
): Promise<SchoolAnswer<z.output<typeof saveMarks.output>> | null> {
  return postToApp({ body, path: "/api/marks" });
}
