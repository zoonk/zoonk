import { answerCall, readCallBody, refuseCall } from "@/lib/practice-call-request";
import { callDoorInput, openCallDoor } from "@zoonk/core/practice/call/hear-call-line";

/** What the other person goes on with, once our rules let them say it. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/practice/calls/[connection]/door">,
): Promise<Response> {
  const body = await readCallBody(request, callDoorInput.omit({ connectionId: true }));

  if (body instanceof Response) {
    return body;
  }

  const { connection } = await params;
  const door = callDoorInput.safeParse({ ...body, connectionId: connection });
  const opened = door.success ? await openCallDoor(door.data) : null;
  return opened?.status === "ready" ? answerCall(opened.data) : refuseCall();
}
