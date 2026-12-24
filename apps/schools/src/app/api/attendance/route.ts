import { runSchoolCapability } from "@zoonk/core/schools/access/run-school-capability";
import { getRoll } from "@zoonk/core/schools/attendance/get-attendance";
import { takeAttendance } from "@zoonk/core/schools/attendance/take-attendance";
import { BEFORE_TELLING_MS } from "@zoonk/core/schools/attendance/write-absences";
import { startSendingMessages } from "@zoonk/core/schools/messages/run-due-messages";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type NextRequest } from "next/server";
import { z } from "zod";

const sentSchema = z.strictObject({ input: z.unknown(), key: uuidSchema() });

/** A route, not a Server Action: a phone may send this after a release its page has never seen. */
export const POST = appPostRoute("attendanceRoute", async (request) => {
  const sent = sentSchema.safeParse(await readJsonBody(request));

  if (!sent.success) {
    return { status: "invalid" };
  }

  const { input, key } = sent.data;
  const answer = await runSchoolCapability({ capability: takeAttendance, key, sent: input });

  // Families of whoever nobody explained hear within two minutes, and not at the next minute's check.
  if (answer.status === "ready") {
    const { here, of } = takeAttendance.output.parse(answer.data);

    if (here < of) {
      startSendingMessages(new Date(Date.now() + BEFORE_TELLING_MS));
    }
  }

  return answer;
});

/** What's saved now, for a phone whose change met somebody else's. */
export async function GET({ nextUrl: { searchParams } }: NextRequest) {
  const [classId, day, slot] = ["classId", "day", "slot"].map((name) => searchParams.get(name));

  if (!isUuid(classId) || !day || !slot) {
    return Response.json({ status: "invalid" });
  }

  return Response.json(await getRoll({ classId, day, slot: Number(slot) }));
}
