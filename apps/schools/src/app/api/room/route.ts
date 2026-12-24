import { runSchoolCapability } from "@zoonk/core/schools/access/run-school-capability";
import { openBoard, showOnBoard } from "@zoonk/core/schools/room/board";
import { getRoom } from "@zoonk/core/schools/room/get-room";
import { saveRoom } from "@zoonk/core/schools/room/save-room";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { isUuid } from "@zoonk/utils/uuid";
import { type NextRequest } from "next/server";
import { z } from "zod";

const CHANGES = { openBoard, saveRoom, showOnBoard };

const sentSchema = z.strictObject({
  change: z.enum(["openBoard", "saveRoom", "showOnBoard"]),
  input: z.unknown(),
});

/** A route, not a Server Action: a phone may send this after a release its page has never seen. */
export const POST = appPostRoute("roomRoute", async (request) => {
  const sent = sentSchema.safeParse(await readJsonBody(request));

  return sent.success
    ? runSchoolCapability({ capability: CHANGES[sent.data.change], sent: sent.data.input })
    : { status: "invalid" };
});

/** A class ready to be asked, for a phone to keep before it loses the signal. */
export async function GET({ nextUrl: { searchParams } }: NextRequest) {
  const classId = searchParams.get("class");
  const classSubjectId = searchParams.get("subject");

  if (!isUuid(classId) || !isUuid(classSubjectId)) {
    return Response.json({ status: "invalid" });
  }

  return Response.json(await getRoom({ classId, classSubjectId }), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
