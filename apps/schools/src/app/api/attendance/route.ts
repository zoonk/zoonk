import { runSchoolCapability } from "@zoonk/core/schools/access/run-school-capability";
import { takeAttendance } from "@zoonk/core/schools/attendance/take-attendance";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const sentSchema = z.strictObject({ input: z.unknown(), key: uuidSchema() });

/** A route, not a Server Action: a phone may send this after a release its page has never seen. */
export const POST = appPostRoute("attendanceRoute", async (request) => {
  const sent = sentSchema.safeParse(await readJsonBody(request));

  if (!sent.success) {
    return { status: "invalid" };
  }

  const { input, key } = sent.data;
  return runSchoolCapability({ capability: takeAttendance, key, sent: input });
});
