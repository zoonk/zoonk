import { type heardLineSchema } from "@/lib/practice-call-contract";
import { answerCall, refuseCall } from "@/lib/practice-call-request";
import { hearCallLine, heardCallLineInput } from "@zoonk/core/practice/call/hear-call-line";
import { readBody } from "@zoonk/learner-web/lib/http/read-body";
import { type z } from "zod";

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/practice/calls/[connection]/line">,
): Promise<Response> {
  const body = await readBody(request, heardCallLineInput.omit({ connectionId: true }));

  if (body instanceof Response) {
    return body;
  }

  const { connection } = await params;
  const line = heardCallLineInput.safeParse({ ...body, connectionId: connection });
  const heard = line.success ? await hearCallLine(line.data) : null;

  if (heard?.status !== "ready") {
    return refuseCall();
  }

  const { danger, goalsDone, leaves, note, opensDoor } = heard.data;

  return answerCall({
    goalsDone,
    isDanger: danger !== null,
    leaves,
    note,
    opensDoor,
  } satisfies z.infer<typeof heardLineSchema>);
}
